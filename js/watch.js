// Channel name -> where to watch it. Same services as V3; no referral codes.
const APPS = [
  [/espn\s*(\+|plus|select|unlimited)|secn\+|accnx/i, "https://www.espn.com/watch/"], [/peacock/i, "https://www.peacocktv.com/watch/sports"], [/paramount/i, "https://www.paramountplus.com/live-tv/"],
  [/prime video|amazon/i, "https://www.amazon.com/gp/video/sports"], [/apple\s*tv/i, "https://tv.apple.com/sports"], [/^(hbo )?max$/i, "https://play.max.com/sports"], [/netflix/i, "https://www.netflix.com/"],
  [/f1\s*tv/i, "https://f1tv.formula1.com/"], [/mlb\.?tv/i, "https://www.mlb.com/live-stream-games"], [/nfl\+/i, "https://www.nfl.com/plus/"], [/league pass/i, "https://www.nba.com/watch/league-pass-stream"], [/hulu/i, "https://www.hulu.com/hub/sports"], [/willow/i, "https://www.willow.tv/"],
];
const YTTV = /^(abc|cbs|nbc|fox|the cw|cw|espn|espn2|espnu|espnews|fs1|fs2|tnt|tbs|trutv|usa|usa net(work)?|cnbc|nfl net(work)?|nba ?tv|nhl net(work)?|golf( channel| chnl)?|cbssn|secn|sec network|accn|acc network|btn|big ten network|ion|telemundo|univision|tudn)$/i;
export const watchLink = (n) => APPS.find(([re]) => re.test(n))?.[1] || (YTTV.test(n.trim()) ? "https://tv.youtube.com/live" : "");
