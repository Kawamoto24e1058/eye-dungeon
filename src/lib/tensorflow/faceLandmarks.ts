import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';

export class FaceLandmarksDetector {
    faceLandmarker: FaceLandmarker | null = null;

    async load(onProgress?: (msg: string) => void) {
        try {
            onProgress?.("Loading MediaPipe WASM...");
            const filesetResolver = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
            );

            onProgress?.("Initializing FaceLandmarker...");
            this.faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
                baseOptions: {
                    modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
                    delegate: "GPU"
                },
                outputFaceBlendshapes: true,
                outputFacialTransformationMatrixes: true,
                runningMode: "VIDEO",
                numFaces: 1
            });

            onProgress?.("MediaPipe Ready.");
        } catch (e) {
            console.error("MediaPipe Init Error:", e);
            throw e;
        }
    }

    detect(video: HTMLVideoElement, startTimeMs: number) {
        if (!this.faceLandmarker) return null;
        try {
            const result = this.faceLandmarker.detectForVideo(video, startTimeMs);
            if (result.faceLandmarks && result.faceLandmarks.length > 0) {
                return result.faceLandmarks[0];
            }
            return null;
        } catch (e) {
            console.error("Detection Error:", e);
            return null;
        }
    }
}

export const faceDetector = new FaceLandmarksDetector();
