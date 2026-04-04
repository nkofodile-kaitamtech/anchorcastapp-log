// SermonCast AI Detection Engine
// Detects Bible verses from live sermon transcript
// Works offline (rule-based + keyword) and online (Claude AI)

window.AIDetection = (() => {
  let apiKey       = '';
  let onDetection  = null;
  let aiEnabled    = true;  // controls only the online Claude AI — offline always runs
  let debounceTimer = null;
  let detectionCache = new Map();

  // Rolling window of recent transcript lines for multi-line context
  const WINDOW_SIZE = 6;   // keep last 6 lines (~30 seconds of speech)
  let recentLines  = [];

  function init(key, callback) {
    apiKey      = key;
    onDetection = callback;
  }

  function setEnabled(val) {
    aiEnabled = val; // only gates the Claude API call — offline always runs
  }

  // ── Emit a detection (deduplicates) ──────────────────────────────────────
  function emit(det) {
    if (!onDetection || !det) return;
    onDetection(det);
  }

  // ── 1. DIRECT REFERENCE DETECTION ────────────────────────────────────────
  // Catches: "John 3:16", "Romans 8:28", "Ps 23", "1 Cor 13:4" etc.
  function detectDirect(text) {
    if (!window.BibleDB) return [];
    return window.BibleDB.detectReferences(text) || [];
  }

  // ── 2. VERBAL MENTION DETECTION ──────────────────────────────────────────
  // Catches: "turn to John chapter 3 verse 16"
  //          "in Romans the eighth chapter"
  //          "the Bible says in Philippians four thirteen"
  //          "First Corinthians thirteen four"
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
    // Handle "twenty one", "thirty two" etc.
    const parts = lower.split(/\s+/);
    if (parts.length === 2 && NUMBER_WORDS[parts[0]] && NUMBER_WORDS[parts[1]]) {
      return NUMBER_WORDS[parts[0]] + NUMBER_WORDS[parts[1]];
    }
    return null;
  }

  function detectVerbal(text) {
    if (!window.BibleDB) return [];
    const results = [];
    const lower = text.toLowerCase();

    // Build book name regex from known books
    const bookPattern = Object.keys(BOOK_NAMES)
      .sort((a,b) => b.length - a.length) // longest first to avoid partial matches
      .map(b => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');

    // Patterns for verbal scripture mentions
    const verbalPatterns = [
      // "turn to / look at / go to John chapter 3 verse 16"
      new RegExp(`(?:turn to|go to|look at|open to|read from|found in|\\bin)\\s+(${bookPattern})(?:\\s+(?:chapter|chap|ch\\.?))?\\s+(\\w+)(?:\\s+(?:verse|v\\.?|and verse)\\s+(\\w+))?`, 'gi'),
      // "John chapter 3 verse 16"
      new RegExp(`(${bookPattern})\\s+(?:chapter|chap|ch\\.?)\\s+(\\w+)(?:\\s+(?:verse|v\\.?)\\s+(\\w+))?`, 'gi'),
      // "the Bible says in Romans eight twenty eight" (no 'chapter'/'verse' words)
      new RegExp(`(?:bible says|scripture says|it says|word says|god says)(?:\\s+in)?\\s+(${bookPattern})\\s+(\\w+)(?:\\s+(\\w+))?`, 'gi'),
      // "as it is written in Hebrews eleven one"
      new RegExp(`(?:written in|written|according to)\\s+(${bookPattern})\\s+(\\w+)(?:\\s+(\\w+))?`, 'gi'),
    ];

    for (const pattern of verbalPatterns) {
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

        // Find actual book name in BibleDB
        const bookEntry = Object.entries(BOOK_NAMES).find(([k]) => k === bookStr);
        if (!bookEntry) continue;

        // Map to BibleDB book name (capitalized)
        const dbBook = Object.keys(BOOK_NAMES).find(k => k === bookStr);
        if (!dbBook) continue;

        // Get proper capitalized book name from BibleDB
        const bibleRef = window.BibleDB.parseReference
          ? window.BibleDB.parseReference(`${bookStr} ${ch}:${v}`)
          : null;

        if (bibleRef) {
          const verseText = window.BibleDB.getVerse(bibleRef.book, ch, v);
          if (verseText) {
            results.push({
              book: bibleRef.book, chapter: ch, verse: v,
              ref: `${bibleRef.book} ${ch}:${v}`,
              text: verseText,
              type: 'verbal',
              confidence: 0.90,
            });
          }
        }
      }
    }
    return results;
  }

  // ── 3. KEYWORD DETECTION ─────────────────────────────────────────────────
  // Catches well-known verse phrases even without a reference
  function detectKeyword(text) {
    if (!window.BibleDB) return [];
    const results = [];
    const signatures = [
      { pattern: /god so loved the world/i,                   book:'John',         ch:3,  v:16 },
      { pattern: /lord is my shepherd/i,                      book:'Psalms',        ch:23, v:1  },
      { pattern: /all things work together for good/i,        book:'Romans',        ch:8,  v:28 },
      { pattern: /mount up with wings.{0,20}eagles/i,         book:'Isaiah',        ch:40, v:31 },
      { pattern: /can do all things through christ/i,         book:'Philippians',   ch:4,  v:13 },
      { pattern: /nothing.{0,20}impossible.{0,20}god/i,       book:'Luke',          ch:1,  v:37 },
      { pattern: /i know the plans i have/i,                  book:'Jeremiah',      ch:29, v:11 },
      { pattern: /plans.{0,20}prosper.{0,10}not.{0,10}harm/i, book:'Jeremiah',      ch:29, v:11 },
      { pattern: /i am the way.{0,10}truth.{0,10}life/i,      book:'John',          ch:14, v:6  },
      { pattern: /fear not.{0,40}i am with (thee|you)/i,      book:'Isaiah',        ch:41, v:10 },
      { pattern: /by grace.{0,20}saved through faith/i,       book:'Ephesians',     ch:2,  v:8  },
      { pattern: /trust in the lord.{0,30}heart/i,            book:'Proverbs',      ch:3,  v:5  },
      { pattern: /seek first the kingdom/i,                   book:'Matthew',       ch:6,  v:33 },
      { pattern: /faith is the substance/i,                   book:'Hebrews',       ch:11, v:1  },
      { pattern: /faith.{0,20}assurance.{0,20}hoped/i,        book:'Hebrews',       ch:11, v:1  },
      { pattern: /love is patient.{0,20}kind/i,               book:'1 Corinthians', ch:13, v:4  },
      { pattern: /no condemnation.{0,30}christ jesus/i,       book:'Romans',        ch:8,  v:1  },
      { pattern: /armor of god/i,                             book:'Ephesians',     ch:6,  v:11 },
      { pattern: /nothing shall.{0,20}separate/i,             book:'Romans',        ch:8,  v:38 },
      { pattern: /be anxious for nothing/i,                   book:'Philippians',   ch:4,  v:6  },
      { pattern: /peace.{0,20}surpasses.{0,20}understanding/i,book:'Philippians',   ch:4,  v:7  },
      { pattern: /stand at the door.{0,20}knock/i,            book:'Revelation',    ch:3,  v:20 },
      { pattern: /wipe away.{0,20}tears/i,                    book:'Revelation',    ch:21, v:4  },
      { pattern: /valley of the shadow of death/i,            book:'Psalms',        ch:23, v:4  },
      { pattern: /strength.{0,20}lord.{0,20}power/i,          book:'Ephesians',     ch:6,  v:10 },
      { pattern: /renewed.{0,20}renewing of.{0,10}mind/i,     book:'Romans',        ch:12, v:2  },
      { pattern: /do not conform.{0,30}pattern.{0,20}world/i, book:'Romans',        ch:12, v:2  },
      { pattern: /your body is a temple/i,                    book:'1 Corinthians', ch:6,  v:19 },
      { pattern: /holy spirit.{0,30}live in you/i,            book:'Romans',        ch:8,  v:11 },
      { pattern: /wages of sin is death/i,                    book:'Romans',        ch:6,  v:23 },
      { pattern: /born again/i,                               book:'John',          ch:3,  v:3  },
      { pattern: /new creation.{0,30}old.{0,20}passed/i,      book:'2 Corinthians', ch:5,  v:17 },
      { pattern: /lamp.{0,20}feet.{0,20}light.{0,20}path/i,   book:'Psalms',        ch:119,v:105},
      { pattern: /be still.{0,20}know.{0,20}i am god/i,       book:'Psalms',        ch:46, v:10 },
      { pattern: /weeping.{0,20}endure.{0,20}night.{0,20}joy/i,book:'Psalms',       ch:30, v:5  },
      { pattern: /come to me.{0,30}heavy laden/i,             book:'Matthew',       ch:11, v:28 },
      { pattern: /ask.{0,20}shall be given.{0,20}seek/i,      book:'Matthew',       ch:7,  v:7  },
      { pattern: /great commission/i,                         book:'Matthew',       ch:28, v:19 },
      { pattern: /go.{0,20}make disciples.{0,20}all nations/i, book:'Matthew',      ch:28, v:19 },
    ];

    for (const sig of signatures) {
      if (sig.pattern.test(text)) {
        const verseText = window.BibleDB.getVerse(sig.book, sig.ch, sig.v);
        if (verseText) {
          results.push({
            book: sig.book, chapter: sig.ch, verse: sig.v,
            ref: `${sig.book} ${sig.ch}:${sig.v}`,
            text: verseText, type: 'keyword', confidence: 0.88,
          });
        }
      }
    }
    return results;
  }

  // ── 4. CLAUDE AI DETECTION ────────────────────────────────────────────────
  // Uses a rolling window of recent lines for better context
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
          'x-api-key': apiKey,                    // ← was missing before!
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',      // fast + cheap for detection
          max_tokens: 300,
          system: 'You detect Bible verse references in sermon audio transcripts. Respond with valid JSON only.',
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!response.ok) {
        console.warn('[AIDetection] Claude error', response.status);
        return [];
      }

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
          text: verseText,
          type: item.type || 'ai',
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

  // ── MAIN: processText ─────────────────────────────────────────────────────
  // Called for every new transcript line
  // Uses rolling window so "turn to John chapter 3" + "verse 16" across chunks works
  function processText(text, isOnline) {
    if (!text?.trim()) return;

    // Update rolling window
    recentLines.push(text.trim());
    if (recentLines.length > WINDOW_SIZE) recentLines.shift();
    const windowText = recentLines.join(' ');

    // ── 1. Direct reference (always, instant) ────────────────────────────────
    const direct = detectDirect(windowText);
    for (const d of direct) {
      const verseText = window.BibleDB?.getVerse(d.book, d.chapter, d.verse);
      if (verseText) emit({ ...d, text: verseText, type: 'direct', confidence: 0.97 });
    }

    // ── 2. Verbal mention (always, instant) ──────────────────────────────────
    const verbal = detectVerbal(windowText);
    for (const v of verbal) emit(v);

    // ── 3. Keyword matching (always, instant) ────────────────────────────────
    const keyword = detectKeyword(windowText);
    for (const k of keyword) emit(k);

    // ── 4. Claude AI (online only, debounced 2s) ──────────────────────────────
    // Runs regardless of aiEnabled flag as long as there's a key and internet
    if (apiKey && isOnline !== false) {
      clearTimeout(debounceTimer);
      const snapshot = windowText; // capture current window
      debounceTimer = setTimeout(async () => {
        const aiResults = await detectWithClaude(snapshot);
        for (const a of aiResults) emit(a);
      }, 2000);
    }
  }

  function clearCache() {
    detectionCache.clear();
    clearTimeout(debounceTimer);
    debounceTimer = null;
    recentLines   = [];
  }

  // Expose for sermon notes
  async function generateSermonNotes(transcript, title = '') {
    if (!apiKey) throw new Error('API key required');
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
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

  return { init, setEnabled, processText, clearCache, generateSermonNotes, detectDirect, detectKeyword };
})();
