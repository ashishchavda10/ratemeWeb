// Fans rate a creator from MIN_POINTS to MAX_POINTS when they support or dislike them.
// The leaderboards add up these points.
export const MIN_POINTS = 1;
export const MAX_POINTS = 10;

// COMPANY QR shown in the support / dislike popup. Paying is optional and is NOT checked
// by the website: points are counted whether or not the fan pays.
// Put your business UPI ID here (from your bank or UPI app), e.g. "yourbusiness@okhdfcbank".
export const PLATFORM_UPI = "platform@upi";
export const PLATFORM_NAME = "Swipe to Support";
// Or use your own QR image instead: save it as public/company-qr.png and set this to "/company-qr.png".
export const PLATFORM_QR_IMAGE: string | null = null;

// Split of money fans pay for a creator: the creator gets CREATOR_SHARE, the company keeps the rest.
export const CREATOR_SHARE = 0.67; // 67% to the creator, 33% to the company
export const creatorCut = (paise: number) => Math.floor(paise * CREATOR_SHARE); // rounded down

// Money a fan can report with "I have paid" (rupees). The website does not verify it.
export const MIN_PAY = 1;
export const MAX_PAY = 5000;

// Mock mode: new profiles go live instantly. In the real version they start as "pending"
// and an admin approves them after verification.
export const MOCK_AUTO_APPROVE = false;

export const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;
export const rupees = (paise: number) => "₹" + (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));
