import { writable, get } from 'svelte/store';

export interface Vector2 {
    x: number;
    y: number;
}

export const MAP_SIZE = 21; // Phase 46: Increased for more complex procedural mazes
export const CELL_SIZE = 100;

// Phase 46: Procedural Maze Generator (Digging Method)
export function generateMaze(width: number, height: number): { map: number[][], goal: Vector2 } {
    const map = Array.from({ length: height }, () => Array(width).fill(1));

    function dig(x: number, y: number) {
        map[y][x] = 0;
        const dirs = [
            [0, -2], [0, 2], [-2, 0], [2, 0]
        ].sort(() => Math.random() - 0.5);

        for (const [dx, dy] of dirs) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && map[ny][nx] === 1) {
                map[y + dy / 2][x + dx / 2] = 0;
                dig(nx, ny);
            }
        }
    }

    dig(1, 1);

    // BFS to find the furthest point from (1, 1) for the goal
    let maxDist = -1;
    let goal = { x: 1, y: 1 };
    const queue: [number, number, number][] = [[1, 1, 0]];
    const visited = new Set<string>(['1,1']);

    while (queue.length > 0) {
        const [cx, cy, dist] = queue.shift()!;
        if (dist > maxDist) {
            maxDist = dist;
            goal = { x: cx, y: cy };
        }

        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const nx = cx + dx;
            const ny = cy + dy;
            const key = `${nx},${ny}`;
            if (nx >= 0 && nx < width && ny >= 0 && ny < height && map[ny][nx] === 0 && !visited.has(key)) {
                visited.add(key);
                queue.push([nx, ny, dist + 1]);
            }
        }
    }

    return { map, goal };
}

export interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number; // 1.0 to 0.0
    color: string;
}

export interface GameState {
    pos: Vector2;
    vel: Vector2;
    angle: number; // In radians
    collisionActive: boolean;
    lightOffset: Vector2; // Pixel offset for the spotlight
    sentinel: {
        pos: Vector2;
        mode: 'patrol';
        targetIdx: number;
    };
    map: number[][]; // Phase 46: Dynamic Map
    goal: Vector2;    // Phase 46: Goal Grid Coords
    stage: number;    // Phase 46: Level tracking
    isCaught: boolean;
    isWin: boolean;   // Phase 46: Stage Clear State
    isGameOver: boolean;
    particles: Particle[];
    shakeIntensity: number;
    scene: 'TITLE' | 'PLAYING';
}

const PATROL_POINTS = [
    { x: 13.5 * CELL_SIZE, y: 1.5 * CELL_SIZE },
    { x: 13.5 * CELL_SIZE, y: 13.5 * CELL_SIZE },
    { x: 7.5 * CELL_SIZE, y: 13.5 * CELL_SIZE },
    { x: 7.5 * CELL_SIZE, y: 1.5 * CELL_SIZE },
];

function createGameEngine() {
    const initialMaze = generateMaze(MAP_SIZE, MAP_SIZE);

    const { subscribe, update, set } = writable<GameState>({
        pos: { x: 1.5 * CELL_SIZE, y: 1.5 * CELL_SIZE },
        vel: { x: 0, y: 0 },
        angle: 0,
        collisionActive: false,
        lightOffset: { x: 0, y: 0 },
        sentinel: {
            pos: { ...initialMaze.goal, x: initialMaze.goal.x * CELL_SIZE, y: initialMaze.goal.y * CELL_SIZE },
            mode: 'patrol',
            targetIdx: 0
        },
        map: initialMaze.map,
        goal: initialMaze.goal,
        stage: 1,
        isCaught: false,
        isWin: false,
        isGameOver: false,
        particles: [],
        shakeIntensity: 0,
        scene: 'TITLE'
    });

    const FRICTION = 0.98; // Phase 49: Low friction for drifting/inertia
    const ACCEL = 0.8;
    const ROT_SPEED = 0.12; // Phase 43: Tighter cornering
    const COLLISION_RADIUS = 20;
    const SENTINEL_SPEED_PATROL = 2.0;

    return {
        subscribe,
        tick: (controls: { forward: number; backward: number; side: number; pitch: number; yaw: number }) => {
            update(state => {
                // 8. Spotlight Offset (Head-linked) - Always update this for interactive title
                const lightOffset = {
                    x: controls.yaw * 300,
                    y: controls.pitch * 300
                };

                if (state.scene === 'TITLE') {
                    return {
                        ...state,
                        lightOffset
                    };
                }

                // 0. If Game Over, only update particles/shake
                if (state.isGameOver) {
                    const nextParticles = state.particles
                        .map(p => ({
                            ...p,
                            x: p.x + p.vx,
                            y: p.y + p.vy,
                            vx: p.vx * 0.95,
                            vy: p.vy * 0.95 + 0.1, // Slight gravity
                            life: p.life - 0.02
                        }))
                        .filter(p => p.life > 0 &&
                            p.x > -500 && p.x < MAP_SIZE * CELL_SIZE + 500 &&
                            p.y > -500 && p.y < MAP_SIZE * CELL_SIZE + 500);

                    return {
                        ...state,
                        lightOffset,
                        particles: nextParticles,
                        shakeIntensity: Math.max(0, state.shakeIntensity * 0.9)
                    };
                }

                let { pos, vel, angle } = state;

                // 1. Update Angle (Yaw based steering)
                angle += controls.side * ROT_SPEED;

                // 2. Calculate Force
                const speed = (controls.forward - controls.backward) * ACCEL;
                vel.x += Math.sin(angle) * speed;
                vel.y -= Math.cos(angle) * speed;

                // 3. Apply Friction
                vel.x *= FRICTION;
                vel.y *= FRICTION;

                // Stop if very slow
                if (Math.abs(vel.x) < 0.1) vel.x = 0;
                if (Math.abs(vel.y) < 0.1) vel.y = 0;

                // 4. Proposed Position
                let nextX = pos.x + vel.x;
                let nextY = pos.y + vel.y;
                let collisionActive = false;

                // 5. Collision Detection (Grid-based)
                let collision = false;

                const checkWall = (px: number, py: number) => {
                    const gridX = Math.floor(px / CELL_SIZE);
                    const gridY = Math.floor(py / CELL_SIZE);
                    if (gridX < 0 || gridX >= MAP_SIZE || gridY < 0 || gridY >= MAP_SIZE) return true;
                    return state.map[gridY][gridX] === 1;
                };

                // Buffer for collision radius
                const buffer = COLLISION_RADIUS;
                if (checkWall(nextX - buffer, nextY) || checkWall(nextX + buffer, nextY) ||
                    checkWall(nextX, nextY - buffer) || checkWall(nextX, nextY + buffer)) {
                    // Collision!
                    vel.x = 0;
                    vel.y = 0;
                    collisionActive = true;

                    // Phase 36: Trigger Explosion on Wall Collision
                    if (!state.isGameOver) {
                        const particles: Particle[] = [];
                        for (let i = 0; i < 18; i++) {
                            const pAngle = Math.random() * Math.PI * 2;
                            const pSpeed = 2 + Math.random() * 5;
                            particles.push({
                                x: pos.x,
                                y: pos.y,
                                vx: Math.cos(pAngle) * pSpeed,
                                vy: Math.sin(pAngle) * pSpeed,
                                life: 1.0,
                                color: i % 2 === 0 ? '#FFE81F' : '#FFF8E1' // Gold & Light Gold
                            });
                        }
                        return {
                            ...state,
                            isGameOver: true,
                            particles,
                            shakeIntensity: 15,
                            collisionActive: true as boolean
                        };
                    }

                    // Reset to previous pos to prevent sticking
                    nextX = pos.x;
                    nextY = pos.y;
                }

                // 6. Noise System
                const throttle = Math.abs(controls.pitch);
                // 5. Update Sentinel (Ph46: Dynamic Guardian Logic)
                let { sentinel } = state;
                let nextSentinelPos = { ...sentinel.pos };
                let nextTargetIdx = sentinel.targetIdx;

                // Sentinel patrols between the goal and the start area
                const targets = [
                    { x: (state.goal.x + 0.5) * CELL_SIZE, y: (state.goal.y + 0.5) * CELL_SIZE },
                    { x: 5.5 * CELL_SIZE, y: 5.5 * CELL_SIZE } // Rough center-start area
                ];

                const target = targets[nextTargetIdx];
                const dx = target.x - sentinel.pos.x;
                const dy = target.y - sentinel.pos.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 10) {
                    nextTargetIdx = (nextTargetIdx + 1) % targets.length;
                } else {
                    nextSentinelPos.x += (dx / dist) * SENTINEL_SPEED_PATROL;
                    nextSentinelPos.y += (dy / dist) * SENTINEL_SPEED_PATROL;
                }

                // Collision with Sentinel
                const distToSentinel = Math.sqrt(
                    Math.pow(nextX - nextSentinelPos.x, 2) +
                    Math.pow(nextY - nextSentinelPos.y, 2)
                );

                const isCaught = distToSentinel < 40;

                // Phase 46: Win Condition (Goal Check)
                const distToGoal = Math.sqrt(
                    Math.pow(nextX - (state.goal.x + 0.5) * CELL_SIZE, 2) +
                    Math.pow(nextY - (state.goal.y + 0.5) * CELL_SIZE, 2)
                );
                const isWin = distToGoal < 50;

                return {
                    ...state,
                    pos: { x: nextX, y: nextY },
                    vel,
                    angle,
                    collisionActive,
                    lightOffset,
                    sentinel: {
                        pos: nextSentinelPos,
                        mode: 'patrol',
                        targetIdx: nextTargetIdx
                    },
                    isCaught,
                    isWin,
                    isGameOver: state.isGameOver || isCaught || isWin,
                    particles: state.particles,
                    shakeIntensity: state.shakeIntensity * 0.9
                };
            });
        },
        reset: () => {
            update(state => {
                // Phase 47: Generate NEW map on every reset (Death OR Win)
                const newMaze = generateMaze(MAP_SIZE, MAP_SIZE);
                const nextMap = newMaze.map;
                const nextGoal = newMaze.goal;
                const nextStage = state.isWin ? state.stage + 1 : state.stage;

                return {
                    ...state,
                    pos: { x: 1.5 * CELL_SIZE, y: 1.5 * CELL_SIZE },
                    vel: { x: 0, y: 0 },
                    angle: 0,
                    collisionActive: false,
                    sentinel: {
                        pos: { x: nextGoal.x * CELL_SIZE, y: nextGoal.y * CELL_SIZE },
                        mode: 'patrol',
                        targetIdx: 0
                    },
                    map: nextMap,
                    goal: nextGoal,
                    stage: nextStage,
                    isCaught: false,
                    isWin: false,
                    isGameOver: false,
                    particles: [],
                    shakeIntensity: 0,
                    scene: 'PLAYING'
                };
            });
        },
        startGame: () => {
            update(state => ({ ...state, scene: 'PLAYING' }));
        },
        resetToTitle: () => {
            const initialMaze = generateMaze(MAP_SIZE, MAP_SIZE);
            set({
                pos: { x: 1.5 * CELL_SIZE, y: 1.5 * CELL_SIZE },
                vel: { x: 0, y: 0 },
                angle: 0,
                collisionActive: false,
                lightOffset: { x: 0, y: 0 },
                sentinel: {
                    pos: { x: initialMaze.goal.x * CELL_SIZE, y: initialMaze.goal.y * CELL_SIZE },
                    mode: 'patrol',
                    targetIdx: 0
                },
                map: initialMaze.map,
                goal: initialMaze.goal,
                stage: 1,
                isCaught: false,
                isWin: false,
                isGameOver: false,
                particles: [],
                shakeIntensity: 0,
                scene: 'TITLE'
            });
        }
    };
}

export const gameEngine = createGameEngine();
