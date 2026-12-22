export const nvidiaGenerationModel = "nvidia/nemotron-3.5-super-vl-120b-a12b";

/** NVIDIA Nemotron 3.5 Super max output tokens (model limit).
 *  Nemotron 3.5 Super supports up to 8192 output tokens per NVIDIA API docs.
 *  Previous 4096 was too low for Arabic Lesson Plan (9 sections). */
export const nvidiaGenerationMaxOutputTokens = 8192;
