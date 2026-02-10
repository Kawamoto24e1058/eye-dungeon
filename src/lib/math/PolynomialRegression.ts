export interface Point {
    x: number;
    y: number;
}

export class PolynomialRegression {
    // Solves for coefficients of 2nd degree polynomial:
    // val = a0 + a1*x + a2*y + a3*x^2 + a4*x*y + a5*y^2
    // We solve for X and Y targets independently.

    static solve(src: Point[], dst: number[]): number[] | null {
        // Need at least 6 points for 6 unknowns.
        if (src.length < 6) return null;

        // Formulate matrices Y = X * A
        // Y is Nx1 vector of target values (e.g. all target X coords)
        // X is Nx6 matrix of terms [1, x, y, x^2, xy, y^2]
        // A is 6x1 vector of coefficients [a0, a1, a2, a3, a4, a5]

        // Solution: A = (X^T * X)^-1 * X^T * Y

        const N = src.length;
        const X_matrix: number[][] = [];
        const Y_vector: number[] = dst;

        for (let i = 0; i < N; i++) {
            const x = src[i].x;
            const y = src[i].y;
            // Terms: 1, x, y, x*x, x*y, y*y
            X_matrix.push([1, x, y, x * x, x * y, y * y]);
        }

        // 1. Compute X^T * X (6x6)
        const XtX = new Array(6).fill(0).map(() => new Array(6).fill(0));
        const XtY = new Array(6).fill(0);

        for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 6; c++) {
                let sum = 0;
                for (let i = 0; i < N; i++) {
                    sum += X_matrix[i][r] * X_matrix[i][c];
                }
                XtX[r][c] = sum;
            }

            let sumY = 0;
            for (let i = 0; i < N; i++) {
                sumY += X_matrix[i][r] * Y_vector[i];
            }
            XtY[r] = sumY;
        }

        // 2. Invert XtX using Gaussian Elimination (Standard matrix inversion)
        const invXtX = this.invertMatrix(XtX);
        if (!invXtX) return null; // Singular matrix

        // 3. Multiply invXtX * XtY
        const A = new Array(6).fill(0);
        for (let i = 0; i < 6; i++) {
            let sum = 0;
            for (let j = 0; j < 6; j++) {
                sum += invXtX[i][j] * XtY[j];
            }
            A[i] = sum;
        }

        return A;
    }

    static predict(p: Point, coeffs: number[]): number {
        const x = p.x;
        const y = p.y;
        // a0 + a1*x + a2*y + a3*x^2 + a4*x*y + a5*y^2
        return coeffs[0]
            + coeffs[1] * x
            + coeffs[2] * y
            + coeffs[3] * x * x
            + coeffs[4] * x * y
            + coeffs[5] * y * y;
    }

    private static invertMatrix(M: number[][]): number[][] | null {
        // 6x6 Matrix Inversion using Gaussian Elimination augmented with Identity
        const n = 6;
        // Make a copy
        const A = M.map(row => [...row]);
        const I = new Array(n).fill(0).map((_, i) => {
            const row = new Array(n).fill(0);
            row[i] = 1;
            return row;
        });

        for (let i = 0; i < n; i++) {
            // Find pivot
            let pivot = A[i][i];
            let pivotRow = i;
            for (let j = i + 1; j < n; j++) {
                if (Math.abs(A[j][i]) > Math.abs(pivot)) {
                    pivot = A[j][i];
                    pivotRow = j;
                }
            }

            if (Math.abs(pivot) < 1e-10) return null; // Singular

            // Swap
            [A[i], A[pivotRow]] = [A[pivotRow], A[i]];
            [I[i], I[pivotRow]] = [I[pivotRow], I[i]];

            // Normalize
            for (let j = 0; j < n; j++) {
                A[i][j] /= pivot;
                I[i][j] /= pivot;
            }

            // Reduce
            for (let j = 0; j < n; j++) {
                if (i !== j) {
                    const factor = A[j][i];
                    for (let k = 0; k < n; k++) {
                        A[j][k] -= factor * A[i][k];
                        I[j][k] -= factor * I[i][k];
                    }
                }
            }
        }
        return I;
    }
}
