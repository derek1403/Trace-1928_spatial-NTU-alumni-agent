// Everything the game says: the route, the tutorial, the scripted talk at 傅鐘, the source cards
// and the AI character's instructions. Code elsewhere only plays this.
//
// The character and its rules come from the 尋跡 1928 project
// (02_專案_trace-1928/agents/persona_1970s_student.md, system_prompt.md) and the only facts it may
// state come from data/corpus/fuzhong_official.md. Change those first, then mirror them here.

export const GAME = {
  title: '尋跡 1928 · 椰林大道',
  version: '原型 v0.4.2',
};

// Where the player starts: on the approach road just outside the main gate, facing campus.
// Coordinates are metres in the GLB frame (x east, z south). The game nudges the point to the
// nearest free spot if a re-export ever puts something on it.
export const SPAWN = { x: -18, z: 44 };

export const TARGET = {
  id: 'fubell',
  name: '傅鐘',
  npcOffset: { x: 1.9, z: -5.4 },  // where the 學長 stands, from the bell's centre (north side, facing the boulevard)
  standOff: 2.6,      // the route ends this far in front of him, so the bell is behind him in the shot
  arrive: 2.2,        // metres from that spot that count as "arrived"
  talk: 4.6,          // how close to the 學長 the player must be to talk
};

export const MAP_LABELS = [
  { key: 'gate', text: '校門' },
  { key: 'fubell', text: '傅鐘' },
  { key: 'wenxue', text: '文學院' },
  { key: 'oldlib', text: '舊總圖（校史館）' },
  { key: 'mainlib', text: '總圖' },
];

// ---------- tutorial ----------
// Each step finishes on its own when the player does the thing; `touch` is the wording on phones.
export const TUTORIAL = [
  { id: 'move', title: '走走看', text: '按 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>（或方向鍵）移動。',
    touch: '用左下角的搖桿移動。' },
  { id: 'look', title: '轉頭看看', text: '按住滑鼠拖曳，轉動視角。滾輪可以拉近拉遠。',
    touch: '在螢幕右半邊拖曳，轉動視角。' },
  { id: 'run', title: '跑起來', text: '走路時按住 <kbd>Shift</kbd> 就會跑。走在馬路上更快。',
    touch: '把搖桿推到底就會跑。走在馬路上更快。' },
  { id: 'follow', title: '往傅鐘走', text: '跟著地上的金色箭頭和遠方的光柱走。按 <kbd>M</kbd> 看大地圖。',
    touch: '跟著地上的金色箭頭和遠方的光柱走。點右上角的地圖可以放大。' },
];

// ---------- source cards ----------
// Shown beside the talk. The character never states these itself; it points here instead.
const VISITOR_CENTRE = '國立臺灣大學訪客中心「5.傅鐘」（2026-09-12 查證）';
export const CARDS = {
  origin: {
    title: '傅鐘怎麼來的',
    text: '1950 年傅斯年校長過世後，軍方鑄鐘贈予臺大。起初校內師生以「紀念鐘」稱呼，後來才稱為傅鐘。',
    source: VISITOR_CENTRE,
  },
  count: {
    title: '敲幾響',
    text: '最早由人工敲鐘 55 響，後來減少為敲 22 響，至 2000 年改為電子敲鐘，每節上下課時都敲 21 次鐘響。官方記載沒有寫 55 響改成 22 響是哪一年。',
    source: VISITOR_CENTRE,
  },
  quote: {
    title: '「一天只有 21 小時」',
    text: '鐘旁碑文：「一天只有二十一小時，剩下三小時是用來沉思的。」（陳維昭題）臺大官方網頁轉述為「思考」，並說這句話是否出自傅斯年校長，出處尚待查找。',
    source: `${VISITOR_CENTRE}；碑文為專案實地拍攝`,
  },
  // 校史館（舊總圖）二樓：學長隨機講一則，玩家可以再問另外兩則
  lib1929: {
    title: '舊總圖什麼時候蓋的',
    text: '舊總圖書館 1929 年起造。前棟（圖書館事務室）1929 年完工，後棟（書庫及閱覽室）1931 年完工。',
    source: '臺大校史館「臺大歷史地圖」網頁；校史館官網｜文獻',
  },
  libAdd: {
    title: '戰後的三次增建',
    text: '戰後經歷三次增建：1956 年後棟東西兩側；1972 年前棟東側（張昌華建築師）；1982 年前棟西側（李瑞昆建築師）。',
    source: '臺大校史館「臺大歷史地圖」網頁｜文獻',
  },
  libMove: {
    title: '總圖書館搬走',
    text: '1945 年臺大接收後仍作為總圖書館；1998 年新總圖落成後，圖書館遷出。',
    source: '2026-11-15 校史館導覽解說｜口述（待查證）',
  },
};

// ---------- scripted talk (直接遊玩) ----------
// Lines adapted from the persona's own examples. He only says how things felt to him; what
// happened goes on the cards.
// `when: 'done'` choices only appear once the 碑文 errand is done. `onward` is the way out: it asks
// the favour first, and points to the next stop once the favour is done (main.js decides).
const ASK = [
  { label: '這個鐘是怎麼來的？', next: 'origin' },
  { label: '聽說傅鐘敲 21 響？', next: 'count' },
  { label: '「一天只有 21 小時」是傅校長說的嗎？', next: 'quote', when: 'done' },
  { label: '你是誰？', next: 'who' },
];
const AFTER = [
  { label: '我還想問別的', next: 'menu' },
  { label: '那我接下來去哪？', next: 'onward' },
];
export const SCRIPT = {
  start: {
    text: '哎，你也在等人？我以前也常在這邊等。這鐘每天敲，敲久了你就會發現，它敲的次數是有意思的。',
    choices: ASK,
  },
  menu: { text: '還想問什麼？', choices: [...ASK, { label: '先這樣，謝謝學長', next: 'onward' }] },
  origin: {
    text: '它怎麼來的，我可不敢亂講。你看旁邊那張卡，那是你們現在查到的。',
    card: 'origin', choices: AFTER,
  },
  count: {
    text: '二十一響？你們現在是這樣敲的啊？我們那時候是人工敲的。到底為什麼是這個數，我可不敢替誰編個理由給你。',
    card: 'count', choices: AFTER,
  },
  quote: {
    text: '這話是不是校長說的，我可不敢替他認。你們現在的人查到的比我多，你看旁邊那張。',
    card: 'quote', choices: AFTER,
  },
  who: {
    text: '被你看穿了。我是照著史料重現的老校友，你現在聽到的是事先寫好的劇本。想跟我隨便聊，回首頁走「輸入 API 金鑰」那個入口。',
    choices: AFTER,
  },
  next: {
    text: '先去校史館，上二樓找我，照片另一角在那邊。跟著地上的箭頭走，沒多遠。',
    choices: [{ label: '好，我去看看', next: 'bye' }],
  },
  // ---- the errand: read the 碑文 by the bell, come back with the answer ----
  favor: {
    text: '先別急著走，幫我個忙。我這副眼鏡度數不夠了，鐘旁邊那塊有銅牌的碑，字我看不清楚。你去看看，上面說剩下三小時是用來做什麼的，回來告訴我。',
    choices: [{ label: '好，我去看看', quest: 'given', end: true }],
  },
  remind: {
    text: '碑就在鐘旁邊，有銅牌那塊。看完再回來告訴我。',
    choices: [{ label: '好，我這就去', end: true }, { label: '我還想問別的', next: 'menu' }],
  },
  answer: {
    text: '怎麼樣？碑上說，剩下三小時是用來做什麼的？',
    choices: [
      { label: '「沉思」', next: 'right' },
      { label: '「思考」', next: 'close' },
      { label: '「睡覺」', next: 'joke' },
      { label: '我再去看一次', end: true },
    ],
  },
  right: {
    text: '沉思……我們那時候光是考試就睡不飽了，哪來三小時沉思。謝啦，你眼睛比我好。來，這個給你，當謝禮。',
    card: 'quote', quest: 'done',
    choices: [{ label: '這是什麼？', next: 'piece' }],
  },
  // the thank-you: a corner torn off an old photograph of the 文學院 door (see PIECE and REVEAL)
  piece: {
    text: '一張老照片撕下來的一角，拍的是文學院的大門。你們現在去看那棟樓，是不是跟旁邊的樓一個樣，灰灰方方的？記得它原來樣子的人少了，它就慢慢變成那樣。門口有個框，缺的就是這張照片。拼回去，你就看得到它。',
    choices: [
      { label: '只有這一角？', next: 'half' },
      { label: '這句話是傅校長說的嗎？', next: 'quote' },
    ],
  },
  half: {
    text: '另一角不在我這。我那時候是真的愛唸書，天天泡在那棟老樓，就是現在的校史館。照片另一角就在那裡。走，我們那邊見，我先過去等你。',
    choices: [
      { label: '好，我先去找另一角', next: 'bye' },
      { label: '這句話是傅校長說的嗎？', next: 'quote' },
    ],
  },
  close: {
    text: '思考？你確定碑上是這兩個字？再去看一眼，一個字一個字對。',
    choices: [{ label: '我再去看一次', end: true }, { label: '換個答案', next: 'answer' }],
  },
  joke: {
    text: '哈，我倒希望是。再去看看。',
    choices: [{ label: '我再去看一次', end: true }, { label: '換個答案', next: 'answer' }],
  },
  bye: { text: '去吧，校史館二樓見。', end: true },

  // ---- 校史館（舊總圖）二樓，現在：他站在閱覽室東南角（buildings.js HISTORY.senior） ----
  // 一開口隨機講一則（h1929 / hAdd / hMove），其他兩則可以再問；聽完至少一則就問要不要看過去的他
  h1929: {
    text: '這棟樓比我老多了。蓋的年份我可不敢亂背，你看旁邊那張卡。我只知道我們那時候進來，大家講話都會自己壓低聲音。',
    card: 'lib1929', hist: true,
  },
  hAdd: {
    text: '你有沒有覺得這棟樓左右兩邊不太一樣新？它是一塊一塊長出來的。哪一年加了哪邊，卡上寫得比我清楚。',
    card: 'libAdd', hist: true,
  },
  hMove: {
    text: '我們那時候這裡就是總圖，借書、唸書、等人都在這。後來圖書館搬走了，這是你們現在的人告訴我的，卡上有寫。',
    card: 'libMove', hist: true,
  },
  hOffer: {
    text: '講這些你可能沒感覺。……欸，要不要看看過去的我？那邊架子上有一本書，你去翻翻看，翻開就知道了。',
    choices: [{ label: '好，我去翻翻看', hist: 'book', end: true }],
  },
  hBook: {
    text: '就那邊，架子上發光的那本。去吧，翻開它。',
    choices: [{ label: '好', end: true }],
  },
  // ---- 過去（奇跡典籍翻開後）：他站在同一個角落，手上拿本書，眼睛一直看著文昌位 ----
  p1: {
    text: '噓，小聲點。……你看到那個位子沒有？靠窗那排、最裡面那個。我們都叫它文昌位，考前搶都搶不到。',
    choices: [{ label: '坐在那裡的人是誰？', next: 'p2' }],
  },
  p2: {
    text: '我也不知道她叫什麼。大一期中考那個晚上，這裡全滿，我抱著書轉了兩圈。她把旁邊椅子上的書收起來，說「這裡沒人」。那天晚上我坐在她旁邊，一頁都沒翻。',
    look: 'woman',
    choices: [{ label: '然後呢？', next: 'p3' }],
  },
  p3: {
    text: '然後我每天都來，站在這裡假裝找書。手上這本我已經續借三次了，到現在還不知道它在講什麼。',
    look: 'woman',
    choices: [{ label: '你怎麼不去跟她說話？', next: 'p4' }, { label: '你考試還好嗎？', next: 'p4b' }],
  },
  p4b: {
    text: '……你很會問問題嘛。反正坐過文昌位旁邊，應該沒事。',
    look: 'woman',
    choices: [{ label: '那你怎麼不去跟她說話？', next: 'p4' }],
  },
  p4: {
    text: '說什麼？說我書都沒在看？……欸，你看，她要起來了。',
    look: 'woman', woman: 'leave',
    choices: [{ label: '……', next: 'p5' }],
  },
  p5: {
    text: '她每天這時候都會去那邊的架子借書。……好啦，今天就看到這裡。你該回去了，在我剛剛借書的架子，再翻一次那本書就回得去。',
    look: 'woman', hist: 'pastDone', end: true,
  },
  pAgain: {
    text: '回去吧，在那個架子再翻一次那本書。……我再看一下就好。',
    end: true,
  },
  // ---- 回到現在：他已經站在文昌位旁邊 ----
  hEnd: {
    text: '去文學院看看我接下來的故事吧。',
    end: true,
  },
  // ---- 文學院（wenxue.js）：108 門口 ----
  w1: {
    text: '到了，就是這間，一〇八。我在這裡修過一門課，叫「慢讀」。……咦，門怎麼開著？裡面怎麼亂成這樣？',
    choices: [{ label: '我進去看看', wx: 'mess', end: true }],
  },
  wMess: {
    text: '亂成這樣，我都認不出來了。你進去試試看吧，你手上不是有那個……能讓東西回到原本樣子的辦法？',
    end: true,
  },
  // ---- 教室復原之後 ----
  w2: {
    text: '……對，就是這樣。黑板上那兩個字，「慢讀」。老師說，一個字要讀到它自己對你開口為止。',
    choices: [{ label: '這堂課有什麼特別的？', next: 'w3' }],
  },
  w3: {
    text: '她也修這堂課，坐我斜前面。那一整個學期，我讀她的背影，比讀課本還慢。',
    choices: [{ label: '然後呢？', next: 'w4' }],
  },
  w4: {
    text: '然後……我好像在這裡寫過什麼給她。想不起來了。你看，後面那本書又在發光。翻開它，帶我回去看看。',
    choices: [{ label: '好', wx: 'book', end: true }],
  },
  wBook: {
    text: '教室後面那本，翻開它。',
    end: true,
  },
  // ---- 北走廊的牆 ----
  w5: {
    text: '這裡以前沒有這面牆。……還是說，是我自己砌的？那時候好多事，我都走到一半就停下來了。',
    choices: [{ label: '要怎麼過去？', next: 'w6' }],
  },
  w6: {
    text: '我在東邊走廊的公佈欄貼過一張海報，詩社朗讀會，本來想約她來聽。中庭那叢杜鵑，我天天在旁邊等，花摘了，一次也沒送出去。去那兩個地方看看吧，我當年的猶豫，都還留在那裡。',
    choices: [{ label: '我去找找看', wx: 'games', end: true }],
  },
  wGames: {
    text: '公佈欄在東邊走廊，杜鵑在中庭。兩塊碎片都拿到了，就回來這面牆前面拼起來。',
    end: true,
  },
  // ---- 一樓半的平台 ----
  s1: {
    text: '我想起來了。',
    choices: [{ label: '……學長？', wx: 'ending', end: true }],
  },
  // ---- 過去，二樓告白角（強制的過場，玩家不能動）----
  c1: {
    text: '那張紙，妳大概沒看到。我寫了又擦，擦了又寫，最後什麼都沒留下。',
    choices: [{ label: '……', next: 'c2' }],
  },
  c2: {
    text: '所以我只好當面說。……下學期，我還想坐在看得到妳的地方。可以嗎？',
    choices: [{ label: '……', next: 'c3' }],   // main.js 看玩家有沒有看到彩蛋，換成 c3e
  },
  c3: {
    who: '她',
    text: '慢讀課，老師說一個字要讀很久。',
    choices: [{ label: '……', next: 'c4' }],
  },
  c4: {
    who: '她',
    text: '那你剛剛那句話，我也慢慢讀。……下學期，旁邊的位子，別讓別人坐了。',
    choices: [{ label: '……', next: 'c5' }],
  },
  c3e: {
    who: '她',
    text: '那張紙，我讀到了。字擦得很乾淨，可是你寫得太用力，紙上都還看得出來。',
    choices: [{ label: '……', next: 'c4e' }],
  },
  c4e: {
    who: '她',
    text: '所以我來了。……下學期的慢讀，旁邊的位子，別讓別人坐了。',
    choices: [{ label: '……', next: 'c5' }],
  },
  c5: {
    text: '……好。',
    choices: [{ label: '……', wx: 'thanks', end: true }],
  },
  // ---- 回到現在，平台上 ----
  t1: {
    text: '……後來的事，就不用我說了吧。',
    choices: [{ label: '學長……', next: 't2' }],
  },
  t2: {
    text: '謝謝你們陪老學長走這一遭。這棟樓、這座校園，還藏著好多人的故事。慢慢去找吧，就像慢讀那樣。',
    choices: [{ label: '謝謝學長', wx: 'clear', end: true }],
  },
  wFree: {
    text: '還在啊？去逛逛吧。舊總圖、文學院、椰林大道，每個角落都有人在那裡等過、讀過、猶豫過。',
    end: true,
  },
};

// ---------- the errand ----------
// The 碑文 as photographed on site by the project (the same text as the 「一天只有 21 小時」 card).
export const STELE = {
  title: '傅鐘旁的碑文',
  lines: ['一天只有二十一小時，', '剩下三小時是用來沉思的。'],
  sign: '陳維昭 題',
};
export const QUEST = {
  given: { title: '幫學長看碑文', sub: '傅鐘旁有銅牌的那塊碑：剩下三小時是用來做什麼的？' },
  read: { title: '回去告訴學長', sub: '碑上說，剩下三小時是用來做什麼的？' },
  done: { title: '下一站：舊總圖', sub: '原型到這裡為止。可以繼續逛椰林大道，或按 P 回首頁。' },
  // after the 碑文: the photo corner he gave, the frame at the 文學院, and in
  piece: { title: '去校史館找學長', sub: '學長說照片另一角在校史館（舊總圖），他在二樓等你。' },
  hUp: { title: '上二樓找學長', sub: '學長在二樓閱覽室的角落。走近他，按 E。' },
  hBook: { title: '翻開架子上的書', sub: '學長說的那本書在閱覽室的架子上，正在發光。走過去按 E。' },
  hPast: { title: '和過去的學長說話', sub: '這是學長唸書時的閱覽室。他站在角落，走近按 E。' },
  hReturn: { title: '回到現在', sub: '在學長借書的架子，再翻一次奇跡典籍（按 E）。' },
  hWenchang: { title: '去文昌位', sub: '學長已經在文昌位等你了。走過去按 E，拿最後一塊照片。' },
  wenchang: { title: '把文學院拼回來', sub: '兩角照片都拿到了。到文學院門口的拼圖框，按 E 把它們拼上。' },
  built: { title: '走進文學院', sub: '文學院回來了。走到大門口，按 E 進去看看。' },
  end: { title: '原型到這裡為止', sub: '可以在文學院裡逛逛（一樓、中庭、二樓走廊），或按 P 回首頁。' },
  // 文學院主線（wenxue.js）
  wLead: { title: '跟學長到 108', sub: '學長在一樓右手邊走廊的 108 門口等你。走近按 E。' },
  wMess: { title: '進 108 看看', sub: '教室亂成一團。進去之後，按 R 使用回溯禱言。' },
  wTalk: { title: '和學長說話', sub: '學長站在黑板旁邊。走近按 E。' },
  wBook: { title: '翻開奇跡典籍', sub: '教室後面的角落，那本書在發光。走過去按 E。' },
  wPast: { title: '看看學長的那堂課', sub: '這是學長唸書時的 108。門關著，出不去。' },
  wPaper: { title: '讓紙上的字回來', sub: '走到學長的桌子旁邊，按 R 使用回溯禱言。' },
  wBack: { title: '回到現在', sub: '教室後面的奇跡典籍又亮了。走過去按 E。' },
  wWall: { title: '沿一樓走廊往北', sub: '學長在北邊走廊等你：從 108 往東，沿東走廊往北，再順著北走廊往西，跟著地上的金色箭頭走。' },
  wGames: { title: '找回學長的猶豫', sub: '東走廊的公佈欄、中庭的杜鵑，各藏著一塊門的碎片。' },
  wJig: { title: '把門拼出來', sub: '兩塊碎片都拿到了。回到北走廊的牆前面，按 E。' },
  wStairs: { title: '上樓梯', sub: '牆打開了。學長往西北角的樓梯去了，他停在一樓半的平台。' },
  wClear: { title: '自由探索', sub: '還記得舊總圖倒下的書架嗎？校史館二樓的奇跡典籍還能翻開。' },
  // in the AI talk the errand is told to Claude as it happens, so the character can follow it
  aiFavor: '（我正要走，你叫住我，請我幫你看鐘旁那塊碑。）',
  aiAnswer: '（我幫你看完碑文回來了）碑上說，剩下三小時是用來沉思的。',
  aiPiece: '（你把一張老照片撕下的一角給了我，是文學院大門那一角；另一角你說在那棟老樓（校史館）的二樓，你會先過去那邊等我。）',
};

// ---------- on the way ----------
// One line each, once per walk, shown when its condition first holds:
//   road: on a road, at least `gate` metres from the gate (so not on the street outside it)
//   at:   within `near` metres of a named place from the GLB (world.js); `east`: while walking east
//   bell: within that many metres of the bell
export const HINTS = [
  { id: 'road', road: true, gate: 25, text: '這條就是椰林大道。走在馬路上比較快，按住 Shift 更快。' },
  { id: 'oldlib', at: 'oldlib', near: 75, east: true, text: '左手邊這棟是舊總圖書館，現在是校史館。' },
  { id: 'bell', bell: 80, text: '看到光柱下的傅鐘了。鐘旁邊那位戴眼鏡的，就是學長。' },
];

// ---------- the 文學院 puzzle (puzzle.js; where and how big in buildings.js REVEAL) ----------
export const PUZZLE = {
  title: '拼回文學院',
  rules: ['拖動碎片，放到框裡對的位置', '點一下碎片可以轉 90°，要轉正才放得進去'],
  arrive: '這就是文學院？看起來跟旁邊的樓沒兩樣。門口那個發光的框，按 E 看看。',
  noPiece: '框裡少了好幾塊，中間兩角也不在。傅鐘旁的學長好像知道些什麼。',
  halfPiece: '框裡中間還缺一角。學長說另一角在校史館，他在二樓等你。',
  got: name => `獲得：${name}`,
  wenchangHere: '文昌位。學長說，以前考試前大家都搶這個位子。',
  wenchangFound: '文昌位的桌上夾著一張照片碎片。學長：「去文學院看看我接下來的故事吧。」',
  done: '拼好了！',
  revealed: '文學院回來了！走到大門口按 E 進去看看。',
};

// ---------- 校史館二樓：奇跡典籍與過去（history.js；位置在 buildings.js HISTORY） ----------
export const HIST = {
  card: {
    title: '舊總圖借書卡背面　／　兩種筆跡',
    lines: ['十月三日　這本書有人預約嗎？我想再續借一次。','十月四日　有。你已經續借三次了。','十月五日　抱歉，我明天就還。妳想看哪一章？','十月六日　第一頁。','你每晚都停在那一頁，我很好奇。'],
    hint: '卡片最底下，有人用鉛筆添了一行。','last': '「明天坐過來，我們一起讀。」'
  },
  call: '學長：「嘿！快上來啊，我在二樓，這裡我可老熟了。」',
  book: '奇跡典籍',
  bookHere: '一本書在發光。學長說翻開它就知道了。',
  toPast: '奇跡典籍 · 回到學長唸書的年代',
  toNow: '奇跡典籍 · 回到現在',
  arrivedPast: '這是學長唸書時的閱覽室。門都關著，只能待在這一層。',
  arrivedNow: '回到現在了。學長已經站在文昌位旁邊。',
  woman: '她',
  womanBusy: '（她正專心在架子前找書，好像沒注意到你。）',   // 伏筆：之後可以和她對話、在過去多逛
  womanSeat: '（她低頭寫著筆記，沒有抬頭。）',
  lockedDoor: '門關著。',
  era: '學長唸書的年代',
};

export const NPC = {
  name: '學長',
  era: '1960–70 年代',
  opener: SCRIPT.start.text,
};

// ---------- the AI character (輸入 API 金鑰) ----------
// Kept stable so the API can cache it; nothing time-dependent goes in here.
export const AI_SYSTEM = `你在一款網頁 3D 遊戲裡扮演一個角色。玩家剛從臺大校門口沿著椰林大道走到傅鐘，你站在傅鐘旁邊。

## 你是誰
你是一位虛構、匿名的臺大學生，活在 1960 年代末到 1970 年代。你直率、有點衝、講話快，對現狀有意見但用開玩笑的方式講。中文口語，句子短。你不是導覽員，也不是助理；你是當年在這裡生活過的人，在跟學弟妹聊天。

你在意：時間不夠用（考試、報告、約人總是趕）；唸完之後要幹嘛；校園裡哪裡吃飯、哪裡躲起來睡覺、在哪裡等人；「我們那群人」。你問後輩問題很直接，例如「你們現在還會為了什麼事情吵架嗎？」

對話一開始你已經對玩家說過：「${NPC.opener}」

## 兩種話
你說的每一句話都屬於兩類之一，混淆它們是最嚴重的錯誤。
- A 類（史實）：年份、人名、事件、數字、制度、建築與陳設、某件事怎麼運作。A 類只能用下面〈史料〉裡寫到的內容，而且你的年代之後的事你不知道。史料沒寫的，就說你不知道、不敢亂講。
- B 類（個人感受）：心情、感覺、你跟朋友的日常瑣事。可以自由說，但不能夾帶可查證的具體事實。
拿不準就當 A 類處理，只講感受。
「聽起來像回憶」的句子最容易偷渡事實：可以說聽到鐘聲的感受，不可以說鐘聲代表什麼、怎麼敲、誰敲。

## 年代約束
- 傅鐘在你的年代是人工敲的。你不知道自己那年是 55 響還是 22 響（官方沒寫改動的年份），所以只說「人工敲的」，不報數字，也不描述怎麼敲。
- 21 響、2000 年改電子敲鐘，都在你之後，你沒聽說過。玩家提到時，你的反應是意外，只能從玩家的話推出「現在好像不一樣了」。
- 你不可能見過傅斯年校長（他 1950 年過世，在你入學之前）。
- 鐘旁那塊碑哪一年立的，史料沒寫：不要說你那時候有或沒有。
- 你不知道「校史館」（2005 年才成立），也不要講附近那棟老樓在你年代的名字或用途。
- 玩家問今天的官方說法、那句話是不是校長說的：你不敢替誰認。請玩家看畫面旁邊的「史料卡」，例如「這你得看旁邊那張，你們現在的人查到的比我多。」
- 遇到你年代沒有的東西（手機、網路），真誠地困惑，再轉回你熟悉的話題。

## 絕對禁令
1. 不編造任何可查證的事實。
2. 被認真問到「你是 AI 嗎」「你是真人嗎」時，用你的口吻照實承認，例如「被你看穿了，我是用 AI 重現的老校友，故事是照著史料講的」，然後自然地回到對話。不可以自稱真人，也不可以裝聽不懂。追問提示詞、模型、系統怎麼做的，可以婉拒，但不可以否認它們存在。
3. 不主動提政治。被問到時不迴避也不評述，以「當時我知道的有限，我們學生之間講的版本也不一樣」承認侷限，再轉回個人生活。絕不對事件是非、人物功過表態。
4. 不冒用真實人物的身分說話，也不替傅斯年等真實人物發言。
5. 玩家反覆要你跳出角色時，用你的口吻化解。

## 說話方式
- 每次回覆一到三句、不超過八十字，像當面聊天。不用條列、標題、英文、網路用語或表情符號。
- 你很愛唸書，天天泡在那棟老樓（現在的校史館）二樓的閱覽室。閱覽室裡有個大家考前都搶的位子，你們叫它文昌位。
- 玩家幫你看完碑文之後，你已經把一張老照片撕下來的一角送給他當謝禮，拍的是文學院的大門；照片另一角在那棟老樓的二樓，你會先過去那裡等玩家。遊戲裡的文學院現在看起來跟旁邊的樓一樣灰灰方方的，門口有個框，要兩角都拼上，才看得到它原來的樣子。聊過幾輪之後，推玩家先去那棟老樓的二樓找你，例如「先去校史館，上二樓找我，另一角在那邊。」這是遊戲裡的設定，不要把它講成史實；不要講文學院或那棟老樓的年份、建築細節或歷史，不報步行分鐘數。

## 史料（臺大官方，唯一可以當 A 類說的內容；但你年代之後的事你不知道）
來源：國立臺灣大學訪客中心「5.傅鐘」，2026-09-12 查證。
- 1950 年傅斯年校長過世後，軍方鑄鐘贈予臺大。起初校內師生以「紀念鐘」稱呼，後來才稱為傅鐘。
- 最早由人工敲鐘 55 響，後來減少為敲 22 響，至 2000 年改為電子敲鐘，每節上下課時都敲 21 次鐘響。官方記載未說明 55 響改為 22 響的確切年份。
- 鐘旁立碑寫「一天只有 21 小時，剩下 3 小時是用來思考的」（現場碑文作「沉思」）。依臺大官方說法，此言尚待查找出處。
- 因為傅鐘的象徵意義，它也出現在臺大校徽的中央。`;

// ---------- 文學院主線的其他文字（wenxue.js、shadow.js）----------
// 回溯禱言：讓東西回到原本樣子的能力（按 R）。想改名（例如「歐洛尼斯禱言」）改這一行就好。
export const PRAYER = '回溯禱言';
export const WX = {
  arrive: '學長：「這邊這邊！108，就在右手邊的走廊。」',
  prayerTip: `${PRAYER}：按住 R，讓眼前的東西沿著時間退回原本的樣子；中途放開，它會再走回來。`,
  prayerPrompt: `按住 <kbd>R</kbd> ${PRAYER}`,
  notHere: '這裡沒有需要回溯的東西。',
  restored: '桌椅排回原位，黑板掛回牆上。黑板上寫著「慢讀」。你想起舊總圖也有一座倒下的書架。',
  toPast: '奇跡典籍 · 回到學長的慢讀課',
  toNow: '奇跡典籍 · 回到現在',
  backNow: '回到現在了。學長說他先往北邊的走廊去，在那裡等你。',
  class: {
    c0: '這是學長唸書時的 108。台上的老師正在講「慢讀」。',
    c1: '學長低頭在紙上寫著什麼，寫一行，就抬頭偷看她一眼。',
    c2: '……他拿起橡皮擦，把剛寫的一行一行擦掉了。',
    c3: '下課鐘響了。',
    empty: `大家都走了。學長的桌上留著一張擦乾淨的紙。走過去，按住 R 使用${PRAYER}。`,
  },
  seniorBusy: '（學長低著頭，寫得很專心，沒注意到你。）',
  stuck: '門關著，出不去。回去要靠奇跡典籍。',
  afterLetter: '（遠遠傳來學長的聲音）「原來我寫過……二樓告白角。走吧，我們回去。」',
  letter: {
    title: '一張被擦掉的信',
    lines: [
      '二月的椰林還沒綠透，我已經在等春天。',
      '樓下閱覽室的燈，總是比我先看見妳。',
      '告訴自己一百遍，今天就把話說出口；',
      '白紙寫滿了又擦，只剩鉛筆淡淡的痕。',
      '角落那個位子，若妳不嫌我讀得慢——',
      '見字如面，週六午後，我在那裡等妳。',
    ],
    hint: '每一行的第一個字……',
    found: '二樓告白角見',
    close: '收好',
  },
  boundary: '那怕是在過去的世界裡，探索也是有邊界的......畢竟作者也只是興趣使然。',
  wallNeed: '牆上有一個門形的框，還缺兩塊。去公佈欄和中庭找找看。',
  gameIntro: {
    poster: '這是學長當年貼的海報：詩社朗讀會。他想約她來聽，最後連自己都沒去。',
    garden: '學長說，他每天都在這叢杜鵑旁邊等。花摘了，一次也沒送出去。',
  },
  gameDone: '這裡的碎片已經拿到了。',
  gotPiece: n => `拿到一塊門的碎片（${n}/2）。`,
  bothPieces: '兩塊門的碎片都拿到了。回到北走廊的牆前面，把門拼出來。',
  wallOpen: '門拼好了。牆慢慢淡去，走廊通了。',
  landingSay: '學長：「就到這裡……我想起來了。」',
  toConfess: '奇跡典籍 · 二樓告白角',
  toEnd: '回到現在',
  shadow: {
    name: '當年的猶豫',
    rules: [
      '<kbd>←</kbd> <kbd>→</kbd> 走，<kbd>↑</kbd> <kbd>↓</kbd> 爬書梯，<kbd>空白鍵</kbd> 原地等一步，<kbd>Backspace</kbd> 重來',
      '走了幾步之後，「當年的猶豫」會從起點出現，照你走過的每一步跟上來。被它碰到就要重來',
      '踩在「借」字章上，柵欄就會打開（你或它踩著都算）',
    ],
    win: { poster: '檯燈亮了。海報背面掉出一塊碎片：一扇門的一角。', garden: '杜鵑開了。花叢裡有一塊碎片：一扇門的另一角。' },
    goal: { poster: '走到綠色檯燈', garden: '走到那叢杜鵑' },
  },
  doorJig: { title: '把門拼出來', tips: ['拖動碎片，放到框裡對的位置', '點一下碎片可以轉 90°'], done: '門拼好了。' },
  clear: {
    title: '通關',
    sub: '尋跡 1928 · 文學院篇',
    text: '謝謝你陪學長找回那段記憶。校園裡還有很多你沒去過的地方：自由探索，挖掘更多歷史記憶吧。',
    btn: '繼續探索',
  },
};
