import { writable } from 'svelte/store';
import { InputMapper, type GameControls } from '../game/InputMapper';

export interface Angles {
    pitch: number;
    yaw: number;
    roll: number;
}

function createCalibrationManager() {
    const { subscribe, set, update } = writable<{
        isCalibrated: boolean; // Now means "Head Tracking Active"
        controls: GameControls;
        currentAngles: Angles;
        offsetAngles: Angles;
        isJustRecorded: boolean;
    }>({
        isCalibrated: true, // Always active in head-tracking mode
        controls: { forward: 0, backward: 0, side: 0, jump: false, crouch: false, pitch: 0, roll: 0 },
        currentAngles: { pitch: 0, yaw: 0, roll: 0 },
        offsetAngles: { pitch: 0, yaw: 0, roll: 0 },
        isJustRecorded: false
    });

    const inputMapper = new InputMapper();

    return {
        subscribe,

        // Replace complex recording with simple center reset
        resetCenter: (angles: Angles) => {
            update(state => ({
                ...state,
                offsetAngles: { ...angles },
                isJustRecorded: true
            }));
            console.log("Head-Tracking Center Reset:", angles);
            setTimeout(() => update(s => ({ ...s, isJustRecorded: false })), 300);
        },

        reset: () => {
            set({
                isCalibrated: true,
                controls: { forward: 0, backward: 0, side: 0, jump: false, crouch: false, pitch: 0, roll: 0 },
                currentAngles: { pitch: 0, yaw: 0, roll: 0 },
                offsetAngles: { pitch: 0, yaw: 0, roll: 0 },
                isJustRecorded: false
            });
        },

        updateAngles: (rawAngles: Angles) => {
            update(state => {
                // Calculate relative angles
                const relPitch = rawAngles.pitch - state.offsetAngles.pitch;
                const relYaw = rawAngles.yaw - state.offsetAngles.yaw;
                const relRoll = rawAngles.roll - state.offsetAngles.roll;

                const controls = inputMapper.map(
                    relPitch,
                    relYaw,
                    relRoll
                );

                return {
                    ...state,
                    currentAngles: rawAngles,
                    controls
                };
            });
        }
    };
}

export const calibrationManager = createCalibrationManager();
