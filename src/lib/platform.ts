/** Devices and operating systems a plugin can be made for, in the order its icons appear. */
export const PLATFORMS = ['mobile', 'macos', 'windows', 'linux'] as const
export type Platform = typeof PLATFORMS[number]
