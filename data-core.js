/* 页边 · Margin — 基础配置与每日摘句 */
window.MARGIN_CONFIG = {
  siteName: '页边 · Margin',
  tagline: '每天一点，读进英文的缝隙里',
  version: '1.0',
  feeds: {
    aeon: 'https://aeon.co/feed.rss',
    bbc6: 'https://podcasts.files.bbci.co.uk/p02pc9tn.rss',
    voa: 'https://learningenglish.voanews.com/podcast/',
    bcIndex: 'https://learnenglish.britishcouncil.org/free-resources/general/magazine-zone'
  },
  rss2json: 'https://api.rss2json.com/v1/api.json?rss_url=',
  translate: {
    endpoint: 'https://api.mymemory.translated.net/get',
    googleEndpoint: 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex',
    googleAltEndpoint: 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t',
    from: 'en',
    to: 'zh-CN',
    maxChars: 280
  }
};

window.MARGIN_QUOTES = [
  {
    en: 'And to make an end is to make a beginning.',
    zh: '每一个结束，都是一个新的开始。',
    by: 'T. S. Eliot',
    from: '“Little Gidding”'
  },
  {
    en: 'Rather than thinking about maths, they are doing it.',
    zh: '它们不是在“想”数学，而是在“做”数学。',
    by: 'Margaret Wertheim',
    from: 'Aeon · How to play mathematics'
  },
  {
    en: 'The notation isn’t the act.',
    zh: '把公式写下来，并不等于行动本身。',
    by: 'Margaret Wertheim',
    from: 'Aeon · How to play mathematics'
  },
  {
    en: 'Some things can only be understood slowly.',
    zh: '有些事，只能慢慢理解。',
    by: '页边手记',
    from: '为《To know a place》而写'
  },
  {
    en: 'How we choose to spend our money says a lot about who we are.',
    zh: '我们如何花钱，很大程度上说明了我们是谁。',
    by: 'The NO Project',
    from: 'British Council · Modern-day slavery'
  },
  {
    en: 'The more you look, the more there is to see.',
    zh: '你看得越多，能看见的就越多。',
    by: '页边手记',
    from: '为《To know a place》而写'
  }
];
