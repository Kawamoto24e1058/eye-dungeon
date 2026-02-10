// Phase 33: Head-Tracking Input Mapper

export interface GameControls {
    forward: number; // 0 to 1
    backward: number; // 0 to 1
    side: number;    // -1 (Left), 0 (None), 1 (Right)
    jump: boolean;
    crouch: boolean;
    pitch: number;
    roll: number;
}

export class InputMapper {
    private readonly PITCH_DEADZONE = 0.08; // Phase 45: Dramatically reduced for instant reaction
    private readonly YAW_DEADZONE = 0.2;   // Phase 42: Increased for stability
    private readonly ROLL_THRESHOLD = 0.25;

    private pitchSmoother = 0;
    private yawSmoother = 0;
    private rollSmoother = 0;
    private readonly ALPHA_YAW = 0.2;   // Phase 44: Smooth but responsive steering
    private readonly ALPHA_PITCH = 0.6; // Phase 44: Direct and sharp throttle reaction

    constructor() { }

    map(pitch: number, yaw: number, roll: number): GameControls {
        // 1. EMA Smoothing (Split Ph44: Direct Pitch, Smoothed Yaw)
        this.pitchSmoother = this.ALPHA_PITCH * pitch + (1 - this.ALPHA_PITCH) * this.pitchSmoother;
        this.yawSmoother = this.ALPHA_YAW * yaw + (1 - this.ALPHA_YAW) * this.yawSmoother;
        this.rollSmoother = 0.2 * roll + (0.8) * this.rollSmoother;

        // 2. Pitch -> Bidirectional Throttle (Ph45: Low Deadzone + 10% Jump Start)
        let forward = 0;
        let backward = 0;

        if (this.pitchSmoother < -this.PITCH_DEADZONE) {
            const rawMag = Math.abs(this.pitchSmoother) - this.PITCH_DEADZONE;
            // Starts at 0.1 (10% power) and scales linearly to 1.0
            forward = 0.1 + (Math.min(1.0, rawMag * 3.5) * 0.9);
        } else if (this.pitchSmoother > this.PITCH_DEADZONE) {
            const rawMag = this.pitchSmoother - this.PITCH_DEADZONE;
            backward = 0.1 + (Math.min(1.0, rawMag * 3.5) * 0.9);
        }

        // 3. Yaw -> Proportional Steering (Ph44: Cubic Scaling for extreme center precision)
        let side = 0;
        if (Math.abs(this.yawSmoother) > this.YAW_DEADZONE) {
            const rawMag = Math.abs(this.yawSmoother) - this.YAW_DEADZONE;
            // Normalize to 0-1 then apply cubic curve
            const normalizedInput = Math.min(1.0, rawMag * 3.0);
            const cubicMag = Math.pow(normalizedInput, 3);
            side = Math.sign(this.yawSmoother) * cubicMag;
        }

        // 4. Roll Actions
        const jump = this.rollSmoother > this.ROLL_THRESHOLD;
        const crouch = this.rollSmoother < -this.ROLL_THRESHOLD;

        return {
            forward,
            backward,
            side,
            jump,
            crouch,
            pitch: this.pitchSmoother,
            roll: this.rollSmoother
        };
    }
}
