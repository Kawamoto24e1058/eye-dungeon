export interface Point3D {
    x: number;
    y: number;
    z: number;
}

export class Vector3 {
    static subtract(a: Point3D, b: Point3D): Point3D {
        return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
    }

    static add(a: Point3D, b: Point3D): Point3D {
        return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
    }

    static length(v: Point3D): number {
        return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    }

    static normalize(v: Point3D): Point3D {
        const len = Vector3.length(v);
        if (len === 0) return { x: 0, y: 0, z: 0 };
        return { x: v.x / len, y: v.y / len, z: v.z / len };
    }

    static dot(a: Point3D, b: Point3D): number {
        return a.x * b.x + a.y * b.y + a.z * b.z;
    }

    static cross(a: Point3D, b: Point3D): Point3D {
        return {
            x: a.y * b.z - a.z * b.y,
            y: a.z * b.x - a.x * b.z,
            z: a.x * b.y - a.y * b.x,
        };
    }

    static scale(v: Point3D, s: number): Point3D {
        return { x: v.x * s, y: v.y * s, z: v.z * s };
    }
}

export class FaceGeometry {
    // MediaPipe Indices
    static IDX_FOREHEAD = 10;
    static IDX_CHIN = 152;
    static IDX_LEFT_EYE_CORNER = 33;
    static IDX_RIGHT_EYE_CORNER = 263;
    static IDX_NOSE_TIP = 1;

    static computeFaceBasis(landmarks: Point3D[]) {
        const forehead = landmarks[this.IDX_FOREHEAD];
        const chin = landmarks[this.IDX_CHIN];
        const leftEye = landmarks[this.IDX_LEFT_EYE_CORNER];
        const rightEye = landmarks[this.IDX_RIGHT_EYE_CORNER];

        if (!forehead || !chin || !leftEye || !rightEye) return null;

        // 1. Y-Axis: Forehead to Chin (Down direction relative to face)
        const vY = Vector3.subtract(chin, forehead);
        const up = Vector3.normalize(vY); // Actually this is "Down" in face local, but let's call it Y-basis

        // 2. X-Axis: Left Eye to Right Eye (Right direction relative to face)
        // Note: In mirrored view/screen space, this might need check.
        // Let's assume standard 3D: Right Eye is on right side of face mesh (from viewer perspective?)
        // MedianPipe: 33 is Left Eye (Viewer Right if mirrored), 263 is Right Eye.
        // Let's standardize: Vector from 33 to 263.
        const vX = Vector3.subtract(rightEye, leftEye);
        const right = Vector3.normalize(vX);

        // 3. Z-Axis (Forward/Normal): Cross Product of X and Y
        // Right x Down = Forward (into screen? or out?)
        // Using Right-Hand Rule: X(Thumb) x Y(Index) = Z(Middle)
        const forward = Vector3.normalize(Vector3.cross(right, up));

        // Re-orthogonalize X to ensure perfect 90 degrees
        // New Right = Up x Forward
        // const constRight = Vector3.normalize(Vector3.cross(up, forward));

        return { x: right, y: up, z: forward, origin: landmarks[this.IDX_NOSE_TIP] };
    }

    static projectPoint(point: Point3D, origin: Point3D, basis: { x: Point3D, y: Point3D, z: Point3D }) {
        const vec = Vector3.subtract(point, origin);
        return {
            x: Vector3.dot(vec, basis.x),
            y: Vector3.dot(vec, basis.y),
            z: Vector3.dot(vec, basis.z)
        };
    }

    // Calculate Pitch (Head Tilt Up/Down)
    // We can use the Y-component of the Forward vector?
    // Or simply the Z-diff between Chin and Forehead?
    static computePitch(basis: { x: Point3D, y: Point3D, z: Point3D }) {
        // If Face is looking straight, Forward.z should be large (near 1 or -1).
        // Forward.y indicates pitch.
        return Math.asin(basis.z.y); // radians
    }
}

export class LandmarkSmoother {
    private history: Point3D[][] = [];
    private alpha: number;

    constructor(alpha: number = 0.5) {
        this.alpha = alpha;
    }

    smooth(landmarks: Point3D[]): Point3D[] {
        if (this.history.length === 0) {
            this.history.push(landmarks);
            return landmarks;
        }

        const prev = this.history[0];
        const smoothed = landmarks.map((curr, i) => {
            const p = prev[i] || curr;
            return {
                x: this.alpha * curr.x + (1 - this.alpha) * p.x,
                y: this.alpha * curr.y + (1 - this.alpha) * p.y,
                z: this.alpha * curr.z + (1 - this.alpha) * p.z
            };
        });

        this.history[0] = smoothed;
        return smoothed;
    }
}
