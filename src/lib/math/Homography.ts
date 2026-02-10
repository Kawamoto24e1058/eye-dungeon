export interface Point {
    x: number;
    y: number;
}

export class Homography {
    // Solves for 3x3 Matrix given 4 source points and 4 destination points.
    // Source: Relative Eye Coords. Destination: Screen Coords (0..1).
    static solve(src: Point[], dst: Point[]): number[] | null {
        if (src.length < 4 || dst.length < 4) return null;

        // Gaussian Elimination for DLT
        // 8 equations for 8 unknowns (H33 = 1)
        // x' = (h11x + h12y + h13) / (h31x + h32y + h33)
        // y' = (h21x + h22y + h23) / (h31x + h32y + h33)

        const system: number[][] = [];

        for (let i = 0; i < 4; i++) {
            const s = src[i];
            const d = dst[i];

            // Equation 1: x
            // h11*sx + h12*sy + h13 - h31*sx*dx - h32*sy*dx = dx
            system.push([s.x, s.y, 1, 0, 0, 0, -s.x * d.x, -s.y * d.x, d.x]);

            // Equation 2: y
            // h21*sx + h22*sy + h23 - h31*sx*dy - h32*sy*dy = dy
            system.push([0, 0, 0, s.x, s.y, 1, -s.x * d.y, -s.y * d.y, d.y]);
        }

        // Gaussian elimination
        const N = 8;
        for (let i = 0; i < N; i++) {
            // Pivot
            let maxRow = i;
            for (let j = i + 1; j < N; j++) {
                if (Math.abs(system[j][i]) > Math.abs(system[maxRow][i])) {
                    maxRow = j;
                }
            }
            [system[i], system[maxRow]] = [system[maxRow], system[i]];

            // Normalize
            const pivot = system[i][i];
            if (Math.abs(pivot) < 1e-8) continue; // Singular

            for (let j = i; j < N + 1; j++) system[i][j] /= pivot;

            // Eliminate
            for (let j = 0; j < N; j++) {
                if (i !== j) {
                    const factor = system[j][i];
                    for (let k = i; k < N + 1; k++) system[j][k] -= factor * system[i][k];
                }
            }
        }

        // Extract coefficients
        const H = new Array(9).fill(0);
        for (let i = 0; i < 8; i++) {
            H[i] = system[i][8];
        }
        H[8] = 1; // Scale factor

        return H;
    }

    static transform(p: Point, H: number[]): Point {
        const x = p.x;
        const y = p.y;

        // Perspective Transform
        const d = H[6] * x + H[7] * y + H[8];
        if (Math.abs(d) < 1e-8) return { x: 0, y: 0 }; // Avoid div by zero

        return {
            x: (H[0] * x + H[1] * y + H[2]) / d,
            y: (H[3] * x + H[4] * y + H[5]) / d
        };
    }
}
