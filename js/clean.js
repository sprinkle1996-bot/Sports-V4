// Everything that keeps advertising out of the app lives here.

/* ---- betting promos ---- */
const BOOKS = /\b(draft\s?kings|fan\s?duel|bet\s?mgm|caesars\s*sportsbook|bet\s?365|espn\s*bet|fanatics\s*(sportsbook|markets)|hard\s*rock\s*bet|bet\s?rivers|prize\s?picks|underdog\s*fantasy|sleeper\s*(picks|promo)|polymarket|kalshi)\b/i;
const PITCH = /\b(promo(tion)?\s*codes?|bonus\s*(code|bets?)|sign[\s-]?up\s*(bonus|offer)|deposit\s*match|no[\s-]sweat|bet\s*\$\d+|get\s*\$\d+|best\s*bets?|(player|game)\s*props?|prop\s*(bets?|picks?)|same[\s-]game\s*parlay|parlays?|ats\s*picks?|against\s*the\s*spread|(moneyline|over\/under|expert|computer|model|free)\s*picks?|how\s*to\s*bet|betting\s*(odds|lines?|picks?|guide|tips?|preview|trends?)|odds,\s*(picks|line|spread|prediction)|picks?,\s*(odds|predictions?)|odds\s*(and|&)\s*(picks|predictions?)|sportsbooks?|dfs\s*(picks|lineups?)|wager(s|ing)?)\b/i;
// Reporting *about* gambling is news, not an ad.
const NEWS_ABOUT = /\b(investigat\w*|suspend\w*|suspension|charged|indict\w*|arrest\w*|probe|scandal|lawsuit|su(es?|ed|ing)|banned|integrity|violat\w*|guilty|legislat\w*|lawmakers?|regulat\w*)\b/i;

export function isPromo({ title = "", description = "", link = "" } = {}) {
  const text = `${title} ${description}`;
  if (PITCH.test(text)) return !(NEWS_ABOUT.test(text) && !/promo|bonus|best\s*bets?|parlay/i.test(text));
  if (BOOKS.test(text)) return !NEWS_ABOUT.test(text);
  return /\/(betting|gambling|sportsbook|odds|picks|promo-code)s?\//i.test(link) && !NEWS_ABOUT.test(text);
}

/* ---- lines inside a story that sell something ---- */
const FILLER = /^\W*(subscribe|sign up|advertis(e)?ment|sponsored|paid content|click here|download (the|our) app|follow us|follow (cbs|espn|yahoo|bbc|sky)|read more:|more:|related:|watch:|buy tickets|get tickets|shop (now|the)|join our|listen to|newsletter|all rights reserved|copyright|this (article|post) (contains|may contain) affiliate|we may earn)/i;
export function isFiller(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t || /^[-_*—\s]+$/.test(t) || /^See AP.s full .* coverage/i.test(t)) return true;
  return FILLER.test(t) || (t.length < 600 && isPromo({ title: t }));
}

/* ---- sponsors' names on events ---- */
const BOWLS = "Rose|Sugar|Orange|Cotton|Fiesta|Peach|Citrus|Sun|Gator|Holiday|Alamo|Liberty|Music City|Las Vegas|Texas|Pinstripe|Independence|Birmingham|Armed Forces|Fenway|Hawai['ʻ‘’]?i|Frisco|Boca Raton|New Orleans|New Mexico|Cure|Camellia|Military|First Responder|Arizona|Potato|Myrtle Beach|Salute to Veterans|Mayo|LA|Detroit|Bahamas|Charlotte";
const BOWL_RE = new RegExp(`^(?:.*?\\s)?((?:${BOWLS}) Bowl)\\b(?: Game)?(?: Classic)?`, "i");
const F1_TITLES = /^(Etihad Airways|Qatar Airways|Singapore Airlines|Aramco|Heineken(?: Silver)?|Louis Vuitton|Lenovo|MSC Cruises|Pirelli|Gulf Air|STC|Crypto\.com|AWS|Mo[eë]t & Chandon|TAG Heuer|Rolex|DHL|Emirates|Santander|Tag Heuer|Barcelona-Catalunya)\s+/i;

export function plainName(name) {
  let s = String(name || "").replace(/\s+/g, " ").trim();
  s = s.replace(/[\s,–—-]*\b(presented|pres\.?|powered|sponsored|driven|delivered|fueled|brought to you)\s+by\b.*$/i, "").trim();
  s = s.replace(/^(College Football Playoff|CFP)\s+(?=(First|Quarter|Semi|National))/i, "");
  s = s.split(/\bat the /i).map((part) => part.replace(BOWL_RE, "$1")).join("at the ");
  s = s.replace(F1_TITLES, "").replace(/\bCarabao Cup\b/i, "League Cup").replace(/\bEmirates FA Cup\b/i, "FA Cup");
  return s;
}

/* ---- article bodies ---- */
const KEEP = new Set(["P", "H2", "H3", "H4", "UL", "OL", "LI", "BLOCKQUOTE", "STRONG", "B", "EM", "I", "BR", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"]);
const DROP = "script,style,iframe,object,embed,form,input,button,noscript,svg,video,audio,aside,nav,header,footer,figure,img,ins,link,meta,photo1,photo2,video1,video2,video3,alsosee,offer,inline1,inline2,inline3";

// Rebuilds a story from an allow-list of plain text tags. Links are
// unwrapped to text, so nothing in a story can lead to a sponsor.
export function cleanStory(source) {
  if (!source) return "";
  const text = /<(p|h[2-4]|ul|ol|div|br)\b/i.test(source)
    ? source
    : source.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p>${l}</p>`).join("");
  const doc = new DOMParser().parseFromString(text, "text/html");
  doc.querySelectorAll(DROP).forEach((n) => n.remove());
  const walk = (node, parent) => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 3) parent.append(c.nodeValue);
      else if (c.nodeType === 1) {
        if (KEEP.has(c.tagName)) {
          const n = document.createElement(c.tagName === "H4" ? "H3" : c.tagName);
          walk(c, n);
          if (n.textContent.trim() || c.tagName === "BR") parent.append(n);
        } else walk(c, parent);
      }
    }
  };
  const box = document.createElement("div");
  walk(doc.body, box);
  box.querySelectorAll("p,li,h2,h3,blockquote").forEach((n) => { if (isFiller(n.textContent)) n.remove(); });
  for (const n of [...box.childNodes]) {
    if (n.nodeType !== 3) continue;
    const t = n.nodeValue.trim();
    if (!t || isFiller(t)) { n.remove(); continue; }
    const p = document.createElement("p"); p.textContent = t; n.replaceWith(p);
  }
  return box.innerHTML;
}

export const plainText = (s) => {
  const d = new DOMParser().parseFromString(String(s || ""), "text/html");
  return (d.body.textContent || "").replace(/\s+/g, " ").trim();
};
