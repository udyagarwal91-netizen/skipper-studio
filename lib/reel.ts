// 20-second reels. The video model stops at 10s per clip, so a long reel is one job that moves through steps:
//   two photos: clip1 + clip2 made at the same time, then joined (a clean cut between two views)
//   one photo:  clip1, last frame of clip1, clip2 starting from that frame, then joined (one continuous take)
// The job row always points at the request of the current step; everything else lives in input.reel.
import { MODELS, VIDEO_NEGATIVE } from './config';
import { submit } from './ai';

type Step = 'clip1' | 'frame' | 'clip2' | 'merge';
export type Reel = { step: Step; prompts: [string, string]; images: string[]; second?: string; clips: string[]; frame?: string; tries: number };
export type ReelRequest = { endpoint: string; requestId: string; reel: Reel };

export const REEL_STAGE: Record<Step, string> = {
  clip1: 'Filming part 1 of 2…',
  frame: 'Filming part 2 of 2…',
  clip2: 'Filming part 2 of 2…',
  merge: 'Joining your reel…',
};

export const clipInput = (prompt: string, image: string, duration: '5' | '10') => ({
  prompt: prompt.slice(0, 2400),
  image_url: image,
  duration,
  negative_prompt: VIDEO_NEGATIVE,
});

export async function startReel(prompts: [string, string], images: string[]): Promise<ReelRequest> {
  const requestId = await submit(MODELS.video, clipInput(prompts[0], images[0], '10'));
  const second = images[1] ? await submit(MODELS.video, clipInput(prompts[1], images[1], '10')) : undefined;
  return { endpoint: MODELS.video, requestId, reel: { step: 'clip1', prompts, images, second, clips: [], tries: 0 } };
}

async function run(reel: Reel): Promise<ReelRequest> {
  if (reel.step === 'frame')
    return { endpoint: MODELS.lastFrame, requestId: await submit(MODELS.lastFrame, { video_url: reel.clips[0], frame_type: 'last' }), reel };
  if (reel.step === 'clip2')
    return { endpoint: MODELS.video, requestId: reel.second || (await submit(MODELS.video, clipInput(reel.prompts[1], reel.frame!, '10'))), reel };
  return {
    endpoint: MODELS.joinVideos,
    requestId: await submit(MODELS.joinVideos, { video_urls: reel.clips, resolution_aspect_ratio_video_index: 0 }),
    reel,
  };
}

/** The current step finished with `url`: start the next one, or return null when the reel is complete. */
export async function nextStep(reel: Reel, url: string): Promise<ReelRequest | null> {
  switch (reel.step) {
    case 'clip1':
      return run({ ...reel, clips: [url], step: reel.second ? 'clip2' : 'frame', tries: 0 });
    case 'frame':
      return run({ ...reel, frame: url, step: 'clip2', tries: 0 });
    case 'clip2':
      return run({ ...reel, clips: [reel.clips[0], url], step: 'merge', tries: 0 });
    case 'merge':
      return null;
  }
}

/** Frame and join steps cost next to nothing, so repeat them once rather than lose the paid clips. */
export const canRepeat = (reel: Reel) => (reel.step === 'frame' || reel.step === 'merge') && reel.tries < 1;
export const repeatStep = (reel: Reel) => run({ ...reel, tries: reel.tries + 1 });
