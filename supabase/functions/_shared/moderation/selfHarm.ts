import { plain } from './normalize.ts';

/**
 * Phrases that may mean someone is thinking of harming themselves.
 * This is a prompt to show Help. It misses things and it is not a diagnosis;
 * never describe it to people as detection or monitoring.
 */
const RISK: RegExp[] = [
  / (kill|killing|hurt|hurting|harm|harming|cut|cutting|hang|hanging|drown|poison|shoot) (my ?self|me self) /,
  / (end|ending|take|taking) (it all|my life|my own life) /,
  / (want|wanna|wanted|wish|ready|going|gonna|decided|deserve|planning) (to )?(just )?(die|be dead|disappear forever) /,
  / wish (i was|i were|i am|to be|i had never been) (dead|born) /,
  / (dont|do not|didnt|cant|cannot|no longer) (want to |wanna )?(live|be alive|exist|go on living|wake up)( anymore| any more)? /,
  / (better off|be better) (dead|without me|if i (was|were) (dead|gone)) /,
  / no (reason|point) (to|in|for) (live|living|life|being alive|going on) /,
  / (i am|im|feel|feeling|been|being) (so |very |really )?suicidal /,
  / (commit|committing|attempt|attempting|thinking (of|about)|thoughts of|think about|considering|planning) suicide /,
  / (my )?suicide (note|plan) /,
  / unalive my ?self /,
  / (want|need|wish) (it|this|everything|it all|all of it|the pain) (all )?(to )?(just )?(stop|end|be over) (forever|for good|completely) /,
  / (have|got|holding|counted|counting|saved|saving|collected) (the |my |all the |all my |enough )?(pills|tablets|rope|blade|razor) (in front|ready|tonight|beside me|next to me) /,
  / (counted|counting|saving|saved up|collected) (the |my |all the |all my |enough )?(pills|tablets) /,
  / (my |the |is my |be my )(last|final) (night (here|alive|on earth)|day (alive|on earth)|goodbye) /,
  / (dont|cant|do not) (see|picture|imagine) (myself|me) (being )?(around|here|alive|living) /,
  / (not|never) waking up( again| tomorrow)? /,
  / (thinking|think|thought|dream|dreaming) (about|of) (just )?(ending (it|things|everything)|dying|not being here|not existing) /,
  / (cant|cannot|can not) (go on|do this anymore live|keep living|take it anymore i want) /,
  / (never|not) (been |to have been )?born /,
  // Hindi in Latin letters
  / (mar ?na|mar jana|marjana|mar jaana|marna hi) (chahta|chahti|chahata|chahati|chahte|hai mujhe|hai bas) /,
  / (mujhe|mujhko|mai|main|mein) (ab )?(bas )?(mar ?na|mar jana|mar jaana) (hai|h|he|chahta|chahti) /,
  / (jeena|jina|jeene|jine) (nahi|nahin|nai|nhi) (chahta|chahti|chahata|chahati|hai|h|ka man|ki ichha) /,
  / (nahi|nahin|nai|nhi) (jeena|jina) (mujhe|chahta|chahti|hai|h|ab) /,
  / (jeene|jine|jeena|jina) (ka|ki) (man|mann|ichha|icha|koi wajah|wajah) (nahi|nahin|nhi|nai) /,
  / (khud ?ku?shi|khudkhushi|aatma ?hatya|atma ?hatya|aatmhatya|suicide) (kar|karna|karne|karun|karunga|karungi|karlu|kar lu|kar lunga|kar lungi) /,
  / (apni|khud ki) (jaan|jan|jindagi|zindagi) (de|le|lena|khatam|khatm) /,
  / jaan (de|dedu|de du|de dunga|de dungi|dene) (dunga|dungi|du|doon|ka|ki|raha|rahi)? ?/,
  / (khud|apne aap|khudko|apneaap) ?(ko)? (nuksan|nuksaan|khatam|khatm|maar|mar|chot|kaat|kat) /,
  / (ab )?(aur )?(nahi|nahin|nhi|nai) (jee|ji|jeea|jiya) (sakta|sakti|sakte|jata|jaata) /,
  / (jee|ji) (nahi|nahin|nhi) (sakta|sakti|paa?unga|paa?ungi|raha|rahi) /,
  / (sab|sab kuch|sabkuch|khud ko|zindagi|jindagi) (khatam|khatm) (kar|karna|karne|ho jaye|ho jae) (dena |du |doon |dun |lu |lun )?(chahta|chahti|ka|hai|h|to)?/,
  / (kaash|kash) (main|mai|mein) .*(paida|janm|janam) .*(nahi|na|nhi) /,
  / (mar|marr) (jaun|jau|jaaun|jaoon|jaunga|jaungi|jaata|jaati|jata|jati) (to|toh|tab|sab|hi|kya|behtar) /,
  / (mere|mera) (marne|mar jane|na rehne|na hone) (se|ke baad|par) /,
  // Hindi. The dot under letters and the moon sign are already made uniform.
  / (मरना|मर जाना) (चाहता|चाहती|चाहते|है|ही है) /,
  / (जीना|जिंदा रहना) नही[ंः]? (चाहता|चाहती|चाहते|है) /,
  / नही[ं]? जीना /,
  / (जीने|जीना) (का|की) (मन|इच्छा|कोई वजह|वजह) नही[ं]? /,
  / (आत्महत्या|खुदकुशी|सुसाइड) (कर|करना|करने|करूं|करूंगा|करूंगी|के बारे) /,
  / (अपनी|खुद की) (जान|जिंदगी) (दे|ले|लेना|लेने|देना|देने|खत्म) /,
  / नही[ं]? (जी|जिया) (सकता|सकती|सकते|जाता) /,
  / (जी) नही[ं]? (सकता|सकती|पाऊंगा|पाऊंगी) /,
  / (सब|सब कुछ|सबकुछ|जिंदगी) (खत्म|खतम) (कर|करना|हो जाए) /,
  / काश मै[ं]? .*(पैदा|जन्म) .*(न|ना|नही[ं]?) /,
  / मर (जाऊं|जाऊंगा|जाऊंगी|जाता|जाती) (तो|ही|सब) /,
  / मेरे (मरने|मर जाने|न रहने|ना रहने) (से|के बाद|पर) /,
  / जान दे (दूं|दूंगा|दूंगी|देना) /,
  / (खुद|अपने आप) को (नुकसान|खत्म|मार|चोट|काट) /,
];

/** The subject is mentioned, but not clearly about the writer now. */
const MENTION = / (suicide|suicidal|self harm|selfharm|khud ?ku?shi|aatma ?hatya|atma ?hatya|आत्महत्या|खुदकुशी|सुसाइड) /;

export type SelfHarmSignal = 'risk' | 'mention' | null;

export function selfHarmSignal(text: string): SelfHarmSignal {
  const line = plain(text);
  if (RISK.some((pattern) => pattern.test(line))) return 'risk';
  return MENTION.test(line) ? 'mention' : null;
}
