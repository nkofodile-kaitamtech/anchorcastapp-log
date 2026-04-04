// AnchorCast AI Detection Engine
// Detects Bible verses from live sermon transcript
// Works offline (rule-based + keyword + content search) and online (Claude AI)

window.AIDetection = (() => {
  let apiKey        = '';
  let onDetection   = null;
  let aiEnabled     = true;
  let debounceTimer = null;
  let detectionCache = new Map();
  let recentEmits    = new Map();
  let learnedPhrases = [];

  const WINDOW_SIZE = 6;
  let recentLines = [];

  async function init(key, callback) {
    apiKey      = key;
    onDetection = callback;
    await reloadLearnedPhrases();
  }

  function setEnabled(val) {
    aiEnabled = val;
  }

  function emit(det) {
    if (!onDetection || !det?.ref) return;
    const key = `${det.ref}|${det.type || 'unknown'}`;
    const now  = Date.now();
    const last = recentEmits.get(key) || 0;
    const cooldownMs = det.type === 'direct' ? 5000 : 12000;
    if (now - last < cooldownMs) return;
    recentEmits.set(key, now);
    if (recentEmits.size > 150) recentEmits.delete(recentEmits.keys().next().value);
    onDetection(det);
  }

  async function reloadLearnedPhrases() {
    try {
      const data = await window.electronAPI?.loadDetectionReviewData?.();
      learnedPhrases = Array.isArray(data?.phrases) ? data.phrases : [];
    } catch (_) { learnedPhrases = []; }
    return learnedPhrases;
  }

  function detectLearnedPhrases(text) {
    if (!window.BibleDB) return [];
    const hay = normalizeDetectionText(text);
    const results = [];
    for (const item of (learnedPhrases || [])) {
      const phrase = normalizeDetectionText(item.phrase || '');
      if (!phrase || !hay.includes(phrase)) continue;
      const parsed = window.BibleDB.parseReference?.(String(item.ref || ''));
      if (!parsed) continue;
      const verseText = window.BibleDB.getVerse(parsed.book, parsed.chapter, parsed.verse || 1);
      if (!verseText) continue;
      results.push({
        book: parsed.book, chapter: parsed.chapter, verse: parsed.verse || 1,
        ref: `${parsed.book} ${parsed.chapter}:${parsed.verse || 1}`,
        text: verseText, type: 'learned', confidence: 0.96,
        sourcePhrase: item.phrase || '',
      });
    }
    return results;
  }

  function normalizeDetectionText(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\brevelations\b/g, 'revelation')
      .replace(/\bfirst\s+/g, '1 ')
      .replace(/\bsecond\s+/g, '2 ')
      .replace(/\bthird\s+/g, '3 ')
      .replace(/[^a-z0-9:\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function detectDirect(text) {
    if (!window.BibleDB) return [];
    return window.BibleDB.detectReferences(text) || [];
  }

  const BOOK_NAMES = {
    'genesis':1,'exodus':2,'leviticus':3,'numbers':4,'deuteronomy':5,
    'joshua':6,'judges':7,'ruth':8,'first samuel':9,'1 samuel':9,'2 samuel':10,
    'second samuel':10,'first kings':11,'1 kings':11,'second kings':12,'2 kings':12,
    'first chronicles':13,'1 chronicles':13,'second chronicles':14,'2 chronicles':14,
    'ezra':15,'nehemiah':16,'esther':17,'job':18,'psalms':19,'psalm':19,
    'proverbs':20,'ecclesiastes':21,'song of solomon':22,'isaiah':23,'jeremiah':24,
    'lamentations':25,'ezekiel':26,'daniel':27,'hosea':28,'joel':29,'amos':30,
    'obadiah':31,'jonah':32,'micah':33,'nahum':34,'habakkuk':35,'zephaniah':36,
    'haggai':37,'zechariah':38,'malachi':39,'matthew':40,'mark':41,'luke':42,
    'john':43,'acts':44,'romans':45,'first corinthians':46,'1 corinthians':46,
    'second corinthians':47,'2 corinthians':47,'galatians':48,'ephesians':49,
    'philippians':50,'colossians':51,'first thessalonians':52,'1 thessalonians':52,
    'second thessalonians':53,'2 thessalonians':53,'first timothy':54,'1 timothy':54,
    'second timothy':55,'2 timothy':55,'titus':56,'philemon':57,'hebrews':58,
    'james':59,'first peter':60,'1 peter':60,'second peter':61,'2 peter':61,
    'first john':62,'1 john':62,'second john':63,'2 john':63,'third john':64,
    '3 john':64,'jude':65,'revelation':66,
  };

  const NUMBER_WORDS = {
    'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,'eight':8,
    'nine':9,'ten':10,'eleven':11,'twelve':12,'thirteen':13,'fourteen':14,
    'fifteen':15,'sixteen':16,'seventeen':17,'eighteen':18,'nineteen':19,
    'twenty':20,'thirty':30,'forty':40,'fifty':50,'sixty':60,
    'first':1,'second':2,'third':3,'fourth':4,'fifth':5,
    'sixth':6,'seventh':7,'eighth':8,'ninth':9,'tenth':10,
  };

  function wordsToNumber(str) {
    if (!str) return null;
    const n = parseInt(str);
    if (!isNaN(n)) return n;
    const lower = str.toLowerCase().trim();
    if (NUMBER_WORDS[lower]) return NUMBER_WORDS[lower];
    const parts = lower.split(/\s+/);
    if (parts.length === 2 && NUMBER_WORDS[parts[0]] && NUMBER_WORDS[parts[1]])
      return NUMBER_WORDS[parts[0]] + NUMBER_WORDS[parts[1]];
    return null;
  }

  function detectVerbal(text) {
    if (!window.BibleDB) return [];
    const results = [];
    const lower = normalizeDetectionText(text);

    const bookPattern = Object.keys(BOOK_NAMES)
      .sort((a, b) => b.length - a.length)
      .map(b => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');

    const patterns = [
      new RegExp(`(?:turn to|go to|look at|open to|read from|found in|\\bin)\\s+(${bookPattern})(?:\\s+(?:chapter|chap|ch\\.?))?\\s+(\\w+)(?:\\s+(?:verse|v\\.?|and verse)\\s+(\\w+))?`, 'gi'),
      new RegExp(`(${bookPattern})\\s+(?:chapter|chap|ch\\.?)\\s+(\\w+)(?:\\s+(?:verse|v\\.?)\\s+(\\w+))?`, 'gi'),
      new RegExp(`(?:bible says|scripture says|it says|word says|god says)(?:\\s+in)?\\s+(${bookPattern})\\s+(\\w+)(?:\\s+(\\w+))?`, 'gi'),
      new RegExp(`(?:written in|written|according to)\\s+(${bookPattern})\\s+(\\w+)(?:\\s+(\\w+))?`, 'gi'),
    ];

    for (const pattern of patterns) {
      let match;
      pattern.lastIndex = 0;
      while ((match = pattern.exec(lower)) !== null) {
        const bookStr = match[1]?.toLowerCase().trim();
        const chStr   = match[2]?.trim();
        const vStr    = match[3]?.trim();
        if (!bookStr || !chStr) continue;
        const ch = wordsToNumber(chStr);
        const v  = vStr ? wordsToNumber(vStr) : 1;
        if (!ch || !v) continue;
        const bibleRef = window.BibleDB.parseReference?.(`${bookStr} ${ch}:${v}`);
        if (bibleRef) {
          const verseText = window.BibleDB.getVerse(bibleRef.book, ch, v);
          if (verseText) results.push({
            book: bibleRef.book, chapter: ch, verse: v,
            ref: `${bibleRef.book} ${ch}:${v}`,
            text: verseText, type: 'verbal', confidence: 0.90,
          });
        }
      }
    }
    return results;
  }

  function detectKeyword(text) {
    if (!window.BibleDB) return [];
    const results = [];
    const signatures = [
      { pattern: /god so loved the world/i,                    book:'John',          ch:3,  v:16 },
      { pattern: /only begotten son/i,                         book:'John',          ch:3,  v:16 },
      { pattern: /whosoever believeth/i,                       book:'John',          ch:3,  v:16 },
      { pattern: /whoever believes.{0,20}perish/i,             book:'John',          ch:3,  v:16 },
      { pattern: /lord is my shepherd/i,                       book:'Psalms',        ch:23, v:1  },
      { pattern: /green pastures/i,                            book:'Psalms',        ch:23, v:2  },
      { pattern: /still waters/i,                              book:'Psalms',        ch:23, v:2  },
      { pattern: /restoreth my soul/i,                         book:'Psalms',        ch:23, v:3  },
      { pattern: /paths of righteousness/i,                    book:'Psalms',        ch:23, v:3  },
      { pattern: /all things work together for good/i,         book:'Romans',        ch:8,  v:28 },
      { pattern: /called according to his purpose/i,           book:'Romans',        ch:8,  v:28 },
      { pattern: /mount up with wings.{0,20}eagles/i,          book:'Isaiah',        ch:40, v:31 },
      { pattern: /wait.{0,20}(on|upon) the lord.{0,20}renew/i, book:'Isaiah',        ch:40, v:31 },
      { pattern: /run and not.{0,10}weary/i,                   book:'Isaiah',        ch:40, v:31 },
      { pattern: /can do all things through christ/i,          book:'Philippians',   ch:4,  v:13 },
      { pattern: /all things through him who strengthens/i,    book:'Philippians',   ch:4,  v:13 },
      { pattern: /nothing.{0,20}impossible.{0,20}god/i,        book:'Luke',          ch:1,  v:37 },
      { pattern: /i know the plans i have/i,                   book:'Jeremiah',      ch:29, v:11 },
      { pattern: /plans.{0,20}prosper.{0,10}not.{0,10}harm/i,  book:'Jeremiah',      ch:29, v:11 },
      { pattern: /thoughts of peace.{0,20}not.{0,20}evil/i,    book:'Jeremiah',      ch:29, v:11 },
      { pattern: /future and a hope/i,                         book:'Jeremiah',      ch:29, v:11 },
      { pattern: /i am the way.{0,10}truth.{0,10}life/i,       book:'John',          ch:14, v:6  },
      { pattern: /no (man|one) cometh.{0,20}father/i,          book:'John',          ch:14, v:6  },
      { pattern: /fear not.{0,40}i am with (thee|you)/i,       book:'Isaiah',        ch:41, v:10 },
      { pattern: /i will strengthen.{0,30}uphold/i,            book:'Isaiah',        ch:41, v:10 },
      { pattern: /by grace.{0,20}saved through faith/i,        book:'Ephesians',     ch:2,  v:8  },
      { pattern: /not of works.{0,20}(lest|so that).{0,20}boast/i, book:'Ephesians', ch:2,  v:9  },
      { pattern: /trust in the lord.{0,30}heart/i,             book:'Proverbs',      ch:3,  v:5  },
      { pattern: /lean not.{0,30}understanding/i,              book:'Proverbs',      ch:3,  v:5  },
      { pattern: /acknowledge him.{0,20}direct.{0,20}paths/i,  book:'Proverbs',      ch:3,  v:6  },
      { pattern: /seek first the kingdom/i,                    book:'Matthew',       ch:6,  v:33 },
      { pattern: /faith is the substance/i,                    book:'Hebrews',       ch:11, v:1  },
      { pattern: /faith.{0,20}assurance.{0,20}hoped/i,         book:'Hebrews',       ch:11, v:1  },
      { pattern: /evidence of things not seen/i,               book:'Hebrews',       ch:11, v:1  },
      { pattern: /love is patient.{0,20}kind/i,                book:'1 Corinthians', ch:13, v:4  },
      { pattern: /love never fails/i,                          book:'1 Corinthians', ch:13, v:8  },
      { pattern: /faith.{0,10}hope.{0,10}love.{0,30}greatest.{0,10}love/i, book:'1 Corinthians', ch:13, v:13 },
      { pattern: /no condemnation.{0,30}christ jesus/i,        book:'Romans',        ch:8,  v:1  },
      { pattern: /armor of god/i,                              book:'Ephesians',     ch:6,  v:11 },
      { pattern: /whole armou?r of god/i,                      book:'Ephesians',     ch:6,  v:11 },
      { pattern: /nothing shall.{0,20}separate/i,              book:'Romans',        ch:8,  v:38 },
      { pattern: /neither death nor life/i,                    book:'Romans',        ch:8,  v:38 },
      { pattern: /separate us from the love/i,                 book:'Romans',        ch:8,  v:39 },
      { pattern: /be anxious for nothing/i,                    book:'Philippians',   ch:4,  v:6  },
      { pattern: /peace.{0,20}surpasses.{0,20}understanding/i, book:'Philippians',   ch:4,  v:7  },
      { pattern: /peace.{0,20}passeth.{0,20}understanding/i,   book:'Philippians',   ch:4,  v:7  },
      { pattern: /stand at the door.{0,20}knock/i,             book:'Revelation',    ch:3,  v:20 },
      { pattern: /wipe away.{0,20}tears/i,                     book:'Revelation',    ch:21, v:4  },
      { pattern: /no more death.{0,20}sorrow.{0,20}crying/i,   book:'Revelation',    ch:21, v:4  },
      { pattern: /valley of the shadow of death/i,             book:'Psalms',        ch:23, v:4  },
      { pattern: /rod and.{0,10}staff.{0,20}comfort/i,         book:'Psalms',        ch:23, v:4  },
      { pattern: /strength.{0,20}lord.{0,20}power/i,           book:'Ephesians',     ch:6,  v:10 },
      { pattern: /renewed.{0,20}renewing of.{0,10}mind/i,      book:'Romans',        ch:12, v:2  },
      { pattern: /do not conform.{0,30}pattern.{0,20}world/i,  book:'Romans',        ch:12, v:2  },
      { pattern: /transformed by the renewing/i,               book:'Romans',        ch:12, v:2  },
      { pattern: /your body is a temple/i,                     book:'1 Corinthians', ch:6,  v:19 },
      { pattern: /holy spirit.{0,30}live in you/i,             book:'Romans',        ch:8,  v:11 },
      { pattern: /wages of sin is death/i,                     book:'Romans',        ch:6,  v:23 },
      { pattern: /gift of god is eternal life/i,               book:'Romans',        ch:6,  v:23 },
      { pattern: /born again/i,                                book:'John',          ch:3,  v:3  },
      { pattern: /new creation.{0,30}old.{0,20}passed/i,       book:'2 Corinthians', ch:5,  v:17 },
      { pattern: /old things.{0,20}passed away/i,              book:'2 Corinthians', ch:5,  v:17 },
      { pattern: /lamp.{0,20}feet.{0,20}light.{0,20}path/i,    book:'Psalms',        ch:119,v:105 },
      { pattern: /be still.{0,20}know.{0,20}i am god/i,        book:'Psalms',        ch:46, v:10 },
      { pattern: /god is our refuge and strength/i,            book:'Psalms',        ch:46, v:1  },
      { pattern: /very present help in trouble/i,              book:'Psalms',        ch:46, v:1  },
      { pattern: /weeping.{0,20}endure.{0,20}night.{0,20}joy/i,book:'Psalms',        ch:30, v:5  },
      { pattern: /come to me.{0,30}heavy laden/i,              book:'Matthew',       ch:11, v:28 },
      { pattern: /i will give you rest/i,                      book:'Matthew',       ch:11, v:28 },
      { pattern: /ask.{0,20}shall be given.{0,20}seek/i,       book:'Matthew',       ch:7,  v:7  },
      { pattern: /ask.{0,20}it shall be given/i,               book:'Matthew',       ch:7,  v:7  },
      { pattern: /go.{0,20}make disciples.{0,20}all nations/i, book:'Matthew',       ch:28, v:19 },
      { pattern: /go.{0,20}teach all nations/i,                book:'Matthew',       ch:28, v:19 },
      { pattern: /great commission/i,                          book:'Matthew',       ch:28, v:19 },
      { pattern: /he is risen|risen from the dead/i,           book:'Matthew',       ch:28, v:6  },
      { pattern: /every knee.{0,20}bow.{0,20}every tongue/i,   book:'Philippians',   ch:2,  v:10 },
      { pattern: /word of god.{0,30}living.{0,20}active/i,     book:'Hebrews',       ch:4,  v:12 },
      { pattern: /sharper than.{0,20}two.{0,10}edged sword/i,  book:'Hebrews',       ch:4,  v:12 },
      { pattern: /greater.{0,20}he that is in you/i,           book:'1 John',        ch:4,  v:4  },
      { pattern: /cast all your.{0,20}(care|anxiety)/i,        book:'1 Peter',       ch:5,  v:7  },
      { pattern: /he careth for you/i,                         book:'1 Peter',       ch:5,  v:7  },
      { pattern: /if my people.{0,20}humble.{0,20}pray/i,      book:'2 Chronicles',  ch:7,  v:14 },
      { pattern: /heal their land/i,                           book:'2 Chronicles',  ch:7,  v:14 },
      { pattern: /in the beginning.{0,10}god created/i,        book:'Genesis',       ch:1,  v:1  },
      { pattern: /heaven and the earth/i,                      book:'Genesis',       ch:1,  v:1  },
      { pattern: /beginning was the word/i,                    book:'John',          ch:1,  v:1  },
      { pattern: /word was with god.{0,20}word was god/i,      book:'John',          ch:1,  v:1  },
      { pattern: /word.{0,20}(became|was made) flesh/i,        book:'John',          ch:1,  v:14 },
      { pattern: /all have sinned/i,                           book:'Romans',        ch:3,  v:23 },
      { pattern: /come short of the glory/i,                   book:'Romans',        ch:3,  v:23 },
      { pattern: /fall short of the glory/i,                   book:'Romans',        ch:3,  v:23 },
      { pattern: /fearfully and wonderfully made/i,            book:'Psalms',        ch:139,v:14 },
      { pattern: /taste and see.{0,20}lord is good/i,          book:'Psalms',        ch:34, v:8  },
      { pattern: /delight.{0,20}in the lord.{0,20}desires/i,   book:'Psalms',        ch:37, v:4  },
      { pattern: /desires of.{0,10}(thine|your) heart/i,       book:'Psalms',        ch:37, v:4  },
      { pattern: /train up a child/i,                          book:'Proverbs',      ch:22, v:6  },
      { pattern: /death and life.{0,20}power of the tongue/i,  book:'Proverbs',      ch:18, v:21 },
      { pattern: /iron sharpens iron/i,                        book:'Proverbs',      ch:27, v:17 },
      { pattern: /above all.{0,20}guard your heart/i,          book:'Proverbs',      ch:4,  v:23 },
      { pattern: /wounded for our transgressions/i,            book:'Isaiah',        ch:53, v:5  },
      { pattern: /bruised for our iniquities/i,                book:'Isaiah',        ch:53, v:5  },
      { pattern: /by his stripes.{0,20}healed/i,               book:'Isaiah',        ch:53, v:5  },
      { pattern: /redeemer liveth/i,                           book:'Job',           ch:19, v:25 },
      { pattern: /redeemer lives/i,                            book:'Job',           ch:19, v:25 },
      { pattern: /love the lord.{0,30}heart.{0,30}soul/i,      book:'Deuteronomy',   ch:6,  v:5  },
      { pattern: /be strong and.{0,20}(good |of a )?courage/i, book:'Joshua',        ch:1,  v:9  },
      { pattern: /not.{0,10}leave.{0,20}nor forsake/i,         book:'Deuteronomy',   ch:31, v:6  },
      { pattern: /choose.{0,20}this day whom.{0,20}serve/i,    book:'Joshua',        ch:24, v:15 },
      { pattern: /as for me and my house/i,                    book:'Joshua',        ch:24, v:15 },
      { pattern: /lord is my light.{0,20}salvation/i,          book:'Psalms',        ch:27, v:1  },
      { pattern: /create in me a clean heart/i,                book:'Psalms',        ch:51, v:10 },
      { pattern: /bless the lord.{0,20}o my soul/i,            book:'Psalms',        ch:103,v:1  },
      { pattern: /this is the day.{0,20}lord.{0,20}made/i,     book:'Psalms',        ch:118,v:24 },
      { pattern: /mercies.{0,20}new every morning/i,           book:'Lamentations',  ch:3,  v:23 },
      { pattern: /great is (thy|your) faithfulness/i,          book:'Lamentations',  ch:3,  v:23 },
      { pattern: /spirit of the lord is upon me/i,             book:'Luke',          ch:4,  v:18 },
      { pattern: /anointed me to preach/i,                     book:'Luke',          ch:4,  v:18 },
      { pattern: /give.{0,30}shall be given unto you/i,        book:'Luke',          ch:6,  v:38 },
      { pattern: /good measure.{0,20}pressed down/i,           book:'Luke',          ch:6,  v:38 },
      { pattern: /let not your heart be troubled/i,            book:'John',          ch:14, v:1  },
      { pattern: /my father.{0,5}s? house.{0,20}many mansions/i, book:'John',        ch:14, v:2  },
      { pattern: /prepare a place for you/i,                   book:'John',          ch:14, v:2  },
      { pattern: /peace i leave with you/i,                    book:'John',          ch:14, v:27 },
      { pattern: /greater love.{0,20}no (man|one)/i,           book:'John',          ch:15, v:13 },
      { pattern: /lay down.{0,20}life for.{0,20}friends/i,     book:'John',          ch:15, v:13 },
      { pattern: /light of the world/i,                        book:'Matthew',       ch:5,  v:14 },
      { pattern: /salt of the earth/i,                         book:'Matthew',       ch:5,  v:13 },
      { pattern: /blessed are the poor in spirit/i,            book:'Matthew',       ch:5,  v:3  },
      { pattern: /blessed are the peacemakers/i,               book:'Matthew',       ch:5,  v:9  },
      { pattern: /our father.{0,20}(which|who) art in heaven/i, book:'Matthew',      ch:6,  v:9  },
      { pattern: /hallowed be thy name/i,                      book:'Matthew',       ch:6,  v:9  },
      { pattern: /repent.{0,20}baptized.{0,30}remission/i,     book:'Acts',          ch:2,  v:38 },
      { pattern: /receive power.{0,30}holy (ghost|spirit)/i,   book:'Acts',          ch:1,  v:8  },
      { pattern: /witnesses.{0,20}unto.{0,30}earth/i,          book:'Acts',          ch:1,  v:8  },
      { pattern: /fruit of the spirit/i,                       book:'Galatians',     ch:5,  v:22 },
      { pattern: /love.{0,5}joy.{0,5}peace.{0,20}(patience|longsuffering)/i, book:'Galatians', ch:5, v:22 },
      { pattern: /walk by faith.{0,20}not by sight/i,          book:'2 Corinthians', ch:5,  v:7  },
      { pattern: /god.{0,20}not given us.{0,20}spirit of fear/i, book:'2 Timothy',   ch:1,  v:7  },
      { pattern: /power.{0,10}love.{0,20}sound mind/i,         book:'2 Timothy',     ch:1,  v:7  },
      { pattern: /all scripture.{0,20}(given by|inspired)/i,    book:'2 Timothy',     ch:3,  v:16 },
      { pattern: /fight the good fight/i,                       book:'2 Timothy',     ch:4,  v:7  },
      { pattern: /finished the (course|race)/i,                 book:'2 Timothy',     ch:4,  v:7  },
      { pattern: /kept the faith/i,                             book:'2 Timothy',     ch:4,  v:7  },
      { pattern: /bring.{0,20}tithes.{0,20}storehouse/i,       book:'Malachi',       ch:3,  v:10 },
      { pattern: /open.{0,20}windows of heaven/i,              book:'Malachi',       ch:3,  v:10 },
      { pattern: /pour.{0,20}out.{0,20}blessing/i,             book:'Malachi',       ch:3,  v:10 },
      { pattern: /new heart.{0,20}new spirit/i,                book:'Ezekiel',       ch:36, v:26 },
      { pattern: /heart of stone.{0,20}heart of flesh/i,       book:'Ezekiel',       ch:36, v:26 },
      { pattern: /call unto me.{0,20}i will answer/i,          book:'Jeremiah',      ch:33, v:3  },
      { pattern: /great and mighty things/i,                   book:'Jeremiah',      ch:33, v:3  },
      { pattern: /with god all things are possible/i,          book:'Mark',          ch:10, v:27 },
      { pattern: /have not.{0,10}because.{0,10}ask not/i,      book:'James',         ch:4,  v:2  },
      { pattern: /draw nigh.{0,20}god.{0,20}draw nigh/i,       book:'James',         ch:4,  v:8  },
      { pattern: /resist the devil.{0,20}he will flee/i,       book:'James',         ch:4,  v:7  },
      { pattern: /count it all joy/i,                          book:'James',         ch:1,  v:2  },
      { pattern: /doers of the word/i,                         book:'James',         ch:1,  v:22 },
      { pattern: /confess.{0,20}sins.{0,20}faithful.{0,20}just.{0,20}forgive/i, book:'1 John', ch:1, v:9 },
    ];

    for (const sig of signatures) {
      if (sig.pattern.test(text)) {
        const verseText = window.BibleDB.getVerse(sig.book, sig.ch, sig.v);
        if (verseText) results.push({
          book: sig.book, chapter: sig.ch, verse: sig.v,
          ref: `${sig.book} ${sig.ch}:${sig.v}`,
          text: verseText, type: 'keyword', confidence: sig.confidence || 0.88,
        });
      }
    }
    return results;
  }

  function detectContentSearch(text) {
    if (!window.BibleDB?.searchVerses) return [];
    const fullText = text.trim();
    if (fullText.split(/\s+/).length < 4) return [];

    const results = [];
    const seen = new Set();

    const snippet1 = fullText.slice(-180);
    if (snippet1.split(/\s+/).length >= 4) {
      const hits = window.BibleDB.searchVerses(snippet1, 'KJV', 3);
      for (const r of hits) {
        if (r.score < 5 || seen.has(r.ref)) continue;
        seen.add(r.ref);
        const confidence = Math.min(0.40 + (r.score * 0.035), 0.85);
        results.push({
          book: r.book, chapter: r.chapter, verse: r.verse, ref: r.ref,
          text: r.text, type: 'content', confidence,
        });
      }
    }

    if (results.length === 0 || results[0].confidence < 0.6) {
      const snippet2 = fullText.slice(-300);
      if (snippet2.length > snippet1.length && snippet2.split(/\s+/).length >= 4) {
        const hits = window.BibleDB.searchVerses(snippet2, 'KJV', 3);
        for (const r of hits) {
          if (r.score < 5 || seen.has(r.ref)) continue;
          seen.add(r.ref);
          const confidence = Math.min(0.40 + (r.score * 0.035), 0.85);
          results.push({
            book: r.book, chapter: r.chapter, verse: r.verse, ref: r.ref,
            text: r.text, type: 'content', confidence,
          });
        }
      }
    }

    results.sort((a, b) => b.confidence - a.confidence);
    return results.slice(0, 3);
  }

  async function detectWithClaude(windowText) {
    if (!apiKey) return [];
    const cacheKey = windowText.slice(-300);
    if (detectionCache.has(cacheKey)) return detectionCache.get(cacheKey);

    const prompt = `You are a Bible verse detector for a live church sermon app.

A preacher may quote, paraphrase, or verbally reference Bible verses. Detect any:
- Direct quotes (even partial)
- Paraphrases of well-known verses
- Verbal mentions like "turn to John 3" or "as Paul wrote in Romans 8"
- Thematic references that clearly point to a specific verse

TRANSCRIPT (last 30 seconds of sermon):
"${windowText}"

Respond ONLY with a JSON array. Each detected verse:
{
  "ref": "Book Chapter:Verse",   (e.g. "John 3:16")
  "confidence": 0.0-1.0,
  "type": "quote" | "paraphrase" | "mention"
}

Return [] if nothing detected. No markdown, no extra text.`;

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 300,
          system: 'You detect Bible verse references in sermon audio transcripts. Respond with valid JSON only.',
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!response.ok) { console.warn('[AIDetection] Claude error', response.status); return []; }

      const data  = await response.json();
      const text  = data.content?.[0]?.text || '[]';
      const clean = text.replace(/```json|```/g, '').trim();
      const items = JSON.parse(clean);

      const enriched = (Array.isArray(items) ? items : []).map(item => {
        if (!item?.ref) return null;
        const parsed = window.BibleDB?.parseReference?.(item.ref);
        if (!parsed) return null;
        const verseText = window.BibleDB.getVerse(parsed.book, parsed.chapter, parsed.verse);
        if (!verseText) return null;
        return {
          book: parsed.book, chapter: parsed.chapter, verse: parsed.verse,
          ref: `${parsed.book} ${parsed.chapter}:${parsed.verse}`,
          text: verseText, type: item.type || 'ai',
          confidence: Math.min(1, Math.max(0, parseFloat(item.confidence) || 0.75)),
        };
      }).filter(Boolean);

      detectionCache.set(cacheKey, enriched);
      if (detectionCache.size > 50) detectionCache.delete(detectionCache.keys().next().value);
      return enriched;

    } catch(e) {
      console.warn('[AIDetection] Claude detection error:', e.message);
      return [];
    }
  }

  function processText(text, isOnline) {
    if (!text?.trim()) return;

    recentLines.push(text.trim());
    if (recentLines.length > WINDOW_SIZE) recentLines.shift();
    const windowText = recentLines.join(' ');

    const direct = detectDirect(windowText);
    for (const d of direct) {
      const verseText = window.BibleDB?.getVerse(d.book, d.chapter, d.verse);
      if (verseText) emit({ ...d, text: verseText, type: 'direct', confidence: 0.97 });
    }

    const verbal = detectVerbal(windowText);
    for (const v of verbal) emit(v);

    const learned = detectLearnedPhrases(windowText);
    for (const l of learned) emit(l);

    const keyword = detectKeyword(windowText);
    for (const k of keyword) emit(k);

    clearTimeout(debounceTimer);
    if (apiKey && isOnline !== false) {
      const snapshot = windowText;
      debounceTimer = setTimeout(async () => {
        const aiResults = await detectWithClaude(snapshot);
        for (const a of aiResults) emit(a);
      }, 2000);
    } else {
      const snapshot = windowText;
      debounceTimer = setTimeout(() => {
        const contentResults = detectContentSearch(snapshot);
        for (const c of contentResults) emit(c);
      }, 1500);
    }
  }

  function clearCache() {
    detectionCache.clear();
    recentEmits.clear();
    clearTimeout(debounceTimer);
    debounceTimer = null;
    recentLines   = [];
  }

  async function generateSermonNotes(transcript, title = '') {
    if (!apiKey) throw new Error('API key required');
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2000,
        messages: [{ role: 'user', content:
          `Generate structured sermon notes from this transcript.\n${title ? `Title: ${title}\n` : ''}\nTRANSCRIPT:\n${transcript}\n\nReturn JSON: { title, topic, summary, mainPoints:[{heading,content,scriptures}], keyVerses:[{ref,text}], practicalApplications:[string], closingThought }\n\nJSON only, no markdown.`
        }],
      }),
    });
    const data = await response.json();
    const text = data.content?.[0]?.text || '{}';
    return JSON.parse(text.replace(/```json|```/g, '').trim());
  }

  return {
    init, setEnabled, processText, clearCache, generateSermonNotes,
    detectDirect, detectKeyword, detectVerbal, detectLearnedPhrases, reloadLearnedPhrases,
  };
})();
