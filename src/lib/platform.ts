/** Devices and operating systems a plugin can be made for, in the order its icons appear. */
export const PLATFORMS = ['mobile', 'macos', 'windows', 'linux'] as const
export type Platform = typeof PLATFORMS[number]

export interface PhoneHints { userAgent: string; userAgentData?: { mobile?: boolean } }

/** Tablets and computers are no phones, however narrow their window is. Plugins made for phones use the same test on themselves. */
export const isPhone = ({ userAgent, userAgentData }: PhoneHints): boolean =>
  userAgentData?.mobile === true || /iPhone|iPod|Android.+Mobile|Windows Phone/iu.test(userAgent)
