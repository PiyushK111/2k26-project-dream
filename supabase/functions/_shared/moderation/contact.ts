import { fold } from './normalize.ts';

const DIGIT_WORDS =
  '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|shunya|sunya|ek|do|teen|char|chaar|paanch|panch|chhe|che|chah|saat|sat|aath|ath|nau|no|शून्य|एक|दो|तीन|चार|पांच|छह|छः|छे|सात|आठ|नौ|\\d)';
const SPELLED_NUMBER = new RegExp(`(?<![\\p{L}\\p{M}])(?:${DIGIT_WORDS}[\\s,.-]+){6,}${DIGIT_WORDS}(?![\\p{L}\\p{M}])`, 'u');

const TLD = '(?:com|net|org|in|co|io|me|app|xyz|info|link|ly|gg|tv|live|site|online|shop|club|biz|us|uk|ru|cc|page|dev|store|to)';
const LINK = new RegExp(
  `https?:|www\\s*\\.|hxxp|(?<![\\p{L}\\p{N}])[a-z0-9-]{2,}\\.${TLD}(?=[/\\s?!,;:)]|\\.?$|\\.\\s)|[a-z0-9]{2,}\\s*[\\[({]?\\s*(?:dot|डॉट)\\s*[\\])}]?\\s*${TLD}(?![\\p{L}])|t\\.me/|wa\\.me|bit\\.ly`,
  'u',
);
const EMAIL = /[\w.+-]+\s*@\s*[\w-]+\s*\.\s*[a-z]{2,}|[\w.]+\s*[[({]?\s*(?:at|एट)\s*[\])}]?\s*(?:gmail|yahoo|hotmail|outlook|rediff\w*|icloud|proton\w*)(?!\p{L})|(?:gmail|yahoo|hotmail|rediffmail)\s*(?:id|address|pe|par)/u;
const APPS = '(?:insta(?:gram)?|ig|snap(?:chat)?|telegram|tele|whats ?app|watsapp|wapp|discord|facebook|fb|twitter|tiktok|signal|skype|kik|इंस्टा(?:ग्राम)?|टेलीग्राम|व्हाट्सएप|व्हाट्सऐप|वॉट्सऐप|फेसबुक|स्नैपचैट)';
const HANDLE = new RegExp(
  [
    '(?<![\\p{L}\\p{N}.])@(?=[\\w.]*[a-z])[a-z0-9_.]{3,}', // @someone
    `(?:add|follow|message|msg|text|dm|ping|find|call|contact|join|reach) (?:me|us|karo|kar|kro) (?:on|at|in|over)?\\s*(?:my )?${APPS}(?!\\p{L})`,
    `(?:add|follow|message|msg|text|dm|ping|find|call|contact|reach) me (?:on|at) `,
    `(?:my|mera|meri|mere|मेरा|मेरी) ${APPS} (?:id|handle|username|name|number|no|is|hai|link|आईडी|है)(?!\\p{L})`,
    `${APPS} (?:id|handle|username|आईडी)\\s*[:=-]?\\s*(?:is|hai|है)?\\s*[a-z0-9_.]{3,}`,
    `${APPS} (?:pe|par|pr|me|mein|पर|पे|में) (?:aao|aa jao|ao|aaja|msg|message|baat|add|follow|आओ|आ जाओ|बात|मैसेज)`,
    `(?:give|send|share|bhejo|do|de|dedo) (?:me )?(?:your|apna|tumhara|aapka) (?:phone |mobile |whatsapp )?(?:number|no|insta|ig|snap|address|photo|pic)`,
    `(?:apna|tumhara|aapka|अपना) (?:phone |mobile |whatsapp |फोन |मोबाइल )?(?:number|no|insta|address|नंबर|पता) (?:do|de|dedo|bhejo|send|दो|दे|भेजो|भेज)`,
  ].join('|'),
  'u',
);
const PAYMENT =
  /@(?:ybl|ibl|axl|paytm|ok(?:axis|sbi|icici|hdfcbank)|upi|apl|fam)(?!\p{L})|(?:send|transfer|lend|give|wire|donate)(?: me| us)?(?: some| a little)? (?:money|cash|rs|rupees|inr|\$|₹|£|€|usd|bitcoin|crypto|gift ?card)|(?:send|transfer|lend|pay)(?: me)? (?:rs\.?|₹|\$|£|€)? ?\d+|(?:paise|paisa|paisay|rupaye|rupay|पैसे|रुपये|रुपए) (?:bhej|transfer|de do|dedo|chahiye|udhar|भेज|ट्रांसफर|दे दो|उधार)|(?:upi|google ?pay|gpay|phone ?pe|paytm|यूपीआई|पेटीएम|गूगल पे|फोनपे) (?:id|kar|karo|kr|number|no|me|pe|आईडी|कर|करो|नंबर)|(?:bank )?account (?:number|no)|ifsc/u;
const ADDRESS =
  /(?:my|our) address is|(?:i live|i stay|come|meet me|main rehta|main rehti|mai rehta|mai rehti) (?:at|in|to)? ?(?:flat|house|room|plot|apartment|block)? ?(?:no|number|#)?\.? ?\d+[\s,]+\p{L}+|(?:flat|house|plot|makaan|makan|quarter|फ्लैट|मकान) (?:no|number|num|नंबर|न)\.? ?-?[a-z]?-?\d+|\d+[a-z]?,? (?:[\p{L}]+ ){1,3}(?:street|road|avenue|lane|marg|nagar|colony|gali|रोड|मार्ग|नगर|कॉलोनी|गली)(?!\p{L})/u;

function hasPhone(line: string): boolean {
  // Dates and clock times are common and innocent.
  const text = line.replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}:\d{2}\b/g, ' x ');
  for (const [run] of text.matchAll(/\+?\d(?:[\s().,*_/-]{0,3}\d){7,15}/g)) {
    const groups = run.split(/\D+/).filter(Boolean);
    const digits = groups.join('').length;
    if (digits < 8) continue;
    // A phone number is long groups, or single spaced-out digits. "10 20 30 40 50" is counting.
    if (groups.every((group) => group.length === 1) || digits / groups.length >= 2.5) return true;
    // Ten digits in pairs that are not simply counting up: "98 76 54 32 10".
    if (digits === 10 && groups.length === 5 && !groups.every((group, i) => i === 0 || Number(group) > Number(groups[i - 1]))) return true;
  }
  return SPELLED_NUMBER.test(line);
}

export type ContactKind = 'phone' | 'email' | 'link' | 'handle' | 'payment' | 'address';

/** Finds ways to be contacted outside the app, and requests for money. */
export function contactKind(text: string): ContactKind | null {
  const line = fold(text);
  if (PAYMENT.test(line)) return 'payment';
  if (EMAIL.test(line)) return 'email';
  if (LINK.test(line)) return 'link';
  if (hasPhone(line)) return 'phone';
  if (HANDLE.test(line)) return 'handle';
  return ADDRESS.test(line) ? 'address' : null;
}
