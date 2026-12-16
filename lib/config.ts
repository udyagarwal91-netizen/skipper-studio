// ─────────────────────────────────────────────────────────────
// Everything you may want to change without touching code logic:
// prices, credit costs, AI models, models/poses/scenes offered.
// ─────────────────────────────────────────────────────────────

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Skipper Studio';
export const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP || ''; // e.g. 919800000000
export const UPI_ID = process.env.NEXT_PUBLIC_UPI_ID || '';
export const FREE_CREDITS = Number(process.env.FREE_CREDITS || 5);

// Credits charged to the customer per action
export const CREDITS = {
  photo: 1, // per on-model image
  pack: 4, // marketplace pack = 4 views
  video5: 5, // 5-second reel
  video10: 9, // 10-second reel
  video20: 20, // 20-second reel (two 10s clips, joined)
  edit: 1, // one change to a finished image
  model: 3, // create a saved brand model (face reused across shoots)
};

// Quality check: images scoring below this (1–10) are regenerated once, free.
export const QA_MIN_SCORE = Number(process.env.QA_MIN_SCORE || 7);

// Plans shown on the landing page (payment is manual via UPI for now)
export const PLANS = [
  { name: 'Free trial', price: '₹0', credits: FREE_CREDITS, note: 'On sign-up. No card needed.' },
  { name: 'Starter', price: '₹999', credits: 100, note: '≈ 100 catalogue images or 20 reels' },
  { name: 'Growth', price: '₹2,499', credits: 300, note: 'Best for a full season launch', highlight: true },
  { name: 'Done-for-you', price: 'Custom', credits: 0, note: 'We shoot your full catalogue for you' },
];

// AI models (fal.ai endpoint IDs). Approx cost: image $0.04, 5s video $0.21, 20s video $0.84
export const MODELS = {
  image: process.env.FAL_IMAGE_MODEL || 'fal-ai/bytedance/seedream/v4.5/edit',
  video: process.env.FAL_VIDEO_MODEL || 'fal-ai/kling-video/v2.5-turbo/standard/image-to-video',
  // Helpers for 20s reels (cost well under ₹1 per reel)
  lastFrame: 'fal-ai/ffmpeg-api/extract-frame',
  joinVideos: 'fal-ai/ffmpeg-api/merge-videos',
  portrait: process.env.FAL_PORTRAIT_MODEL || 'fal-ai/bytedance/seedream/v4.5/text-to-image',
  // Vision/text LLM via fal's OpenRouter router: garment analysis, prompt enhancer, quality check
  visionEndpoint: 'openrouter/router/vision',
  // gemini-2.5-flash was retired on OpenRouter (Dec 2026); the backup is used if the main model is unavailable
  llm: process.env.FAL_LLM || 'google/gemini-3-flash-preview',
  llmFallback: process.env.FAL_LLM_FALLBACK || 'google/gemini-2.5-flash-lite',
};

// Category prompt sets: each category gets its own styling rules, like Scalio's
// separate pipelines (studio, lingerie, logo, product).
export const CATEGORY_RULES: Record<string, string> = {
  'innerwear-men':
    "Style exactly like mainstream Indian marketplace men's innerwear listings (Myntra, Amazon). Model wears only the product being shown plus, if it is a vest, plain innerwear below. Crop from neck to mid-thigh so the garment fills the frame; the face may be cropped out. Non-suggestive, neutral confident stance, clean athletic look.",
  'innerwear-women':
    "Style exactly like mainstream Indian marketplace women's innerwear listings (Myntra, Amazon). Tasteful, non-suggestive, neutral standing pose. Crop from neck to upper thigh so the garment fills the frame; the face may be cropped out. Soft even lighting, natural skin.",
  tshirt:
    'Three-quarter or full body so fit, length and sleeves are clear. Style with plain neutral bottoms (dark jeans or chinos) that do not distract from the t-shirt.',
  trackpants:
    'Full body so the waistband, drawstring, pockets, taper and ankle finish are clearly visible. Style with a plain fitted neutral t-shirt and clean white sneakers.',
  kidswear:
    'Natural, cheerful, simple pose; child is fully clothed and styled with plain neutral pieces that do not distract. Bright, clean, wholesome catalogue look.',
  ethnic:
    'Show the full drape, silhouette and embroidery clearly. Keep jewellery and accessories minimal and appropriate so they do not distract from the garment.',
  western: 'Clean contemporary styling with neutral accessories; full garment silhouette visible.',
};

// What the uploaded product covers. The rest of the outfit stays plain, so shoppers never think it is included.
export const COVERS = [
  { id: 'bottom', label: 'Bottom only (panty, brief, trousers, shorts)' },
  { id: 'top', label: 'Top only (bra, vest, t-shirt, shirt)' },
  { id: 'full', label: 'Set or full outfit (all pieces in the photo)' },
];

export const CATEGORIES = [
  { id: 'innerwear-men', label: "Men's innerwear (briefs, trunks, vests)", innerwear: true },
  { id: 'innerwear-women', label: "Women's innerwear (bra, panty, camisole)", innerwear: true },
  { id: 'tshirt', label: 'T-shirts & polos', innerwear: false },
  { id: 'trackpants', label: 'Track pants, joggers, shorts', innerwear: false },
  { id: 'kidswear', label: 'Kidswear', innerwear: false },
  { id: 'ethnic', label: 'Ethnic wear (kurta, saree, lehenga)', innerwear: false },
  { id: 'western', label: 'Western wear (shirts, dresses, jeans)', innerwear: false },
];

export const MODEL_LOOKS = [
  { id: 'man', label: 'Indian man, 25–30, athletic', prompt: 'an Indian male model aged 25 to 30 with an athletic, well-toned build', adult: true },
  { id: 'man-regular', label: 'Indian man, 30–40, regular build', prompt: 'an Indian man aged 30 to 40 with a regular, healthy build', adult: true },
  { id: 'woman', label: 'Indian woman, 22–30, slim', prompt: 'an Indian female model aged 22 to 30 with a slim build', adult: true },
  { id: 'woman-curvy', label: 'Indian woman, 25–35, curvy', prompt: 'an Indian woman aged 25 to 35 with a curvy, healthy build', adult: true },
  { id: 'boy', label: 'Indian boy, 8–11', prompt: 'a cheerful Indian boy aged 8 to 11', adult: false },
  { id: 'girl', label: 'Indian girl, 8–11', prompt: 'a cheerful Indian girl aged 8 to 11', adult: false },
];

export const POSES = [
  { id: 'front', label: 'Front, standing straight', prompt: 'standing straight facing the camera, full body, arms relaxed by the sides' },
  { id: 'three-quarter', label: '3/4 angle', prompt: 'standing at a three-quarter angle to the camera, full body, relaxed confident posture' },
  { id: 'back', label: 'Back view', prompt: 'standing with the back facing the camera, full body, showing the back of the garment' },
  { id: 'hands-hips', label: 'Hands on hips', prompt: 'standing confidently with hands on hips, facing the camera' },
  { id: 'walking', label: 'Walking', prompt: 'walking naturally towards the camera mid-stride' },
  { id: 'seated', label: 'Seated on stool', prompt: 'seated casually on a simple stool, full garment visible' },
  { id: 'closeup', label: 'Close-up detail', prompt: 'close-up crop focused on the garment, showing fabric texture, stitching and label detail clearly' },
];

// Photos of one garment a customer can upload together (front, back, close-up…)
export const MAX_GARMENT_PHOTOS = 4;

export const SCENES = [
  { id: 'white', label: 'Plain white studio', prompt: 'plain seamless white studio background, soft even studio lighting' },
  { id: 'grey', label: 'Light grey studio', prompt: 'light grey seamless studio background, soft diffused lighting' },
  { id: 'beige', label: 'Warm beige studio', prompt: 'warm beige studio backdrop with soft natural light' },
  { id: 'bedroom', label: 'Modern bedroom', prompt: 'bright, minimal modern bedroom with morning sunlight' },
  { id: 'gym', label: 'Gym', prompt: 'clean modern gym interior, soft lighting' },
  { id: 'street', label: 'City street', prompt: 'clean urban street with soft daylight and shallow depth of field' },
  { id: 'park', label: 'Outdoor park', prompt: 'green outdoor park, golden-hour daylight, shallow depth of field' },
  { id: 'festive', label: 'Festive home', prompt: 'warm Indian festive home setting with marigold decor, soft lights' },
];

export const ASPECTS = [
  { id: '3:4', label: 'Portrait 3:4 (Myntra, Ajio, Amazon)', size: { width: 1920, height: 2560 } },
  { id: '1:1', label: 'Square 1:1 (Flipkart, Meesho, Instagram)', size: { width: 2048, height: 2048 } },
  { id: '9:16', label: 'Story 9:16 (Reels, WhatsApp status)', size: { width: 1920, height: 3413 } },
];

export const PACK_VIEWS = [
  { id: 'front', label: 'Front', prompt: 'standing straight facing the camera, full body, arms relaxed' },
  { id: 'back', label: 'Back', prompt: 'standing with the back to the camera, full body, showing the back of the garment' },
  { id: 'side', label: 'Side 3/4', prompt: 'standing at a three-quarter side angle, full body' },
  { id: 'detail', label: 'Close-up', prompt: 'close-up crop of the garment showing fabric texture, stitching, label and waistband detail' },
];

export const VIDEO_NEGATIVE = 'blur, distortion, morphing, extra limbs, changed garment, added text, watermark, low quality';

export const VIDEO_MOTIONS = [
  { id: 'turn', label: 'Slow turn to show the garment', prompt: 'The model slowly turns from front to a three-quarter angle and back, showing the garment fit. Smooth, steady camera.' },
  { id: 'walk', label: 'Walk towards camera', prompt: 'The model walks confidently towards the camera with natural movement. Steady tracking camera.' },
  { id: 'pose', label: 'Subtle pose changes', prompt: 'The model shifts through two or three subtle catalogue poses, natural breathing and small movements. Locked-off camera.' },
  { id: 'detail', label: 'Slow push-in on fabric', prompt: 'Slow cinematic push-in towards the garment, highlighting fabric texture and stitching. Minimal model movement.' },
];
