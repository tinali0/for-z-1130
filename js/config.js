/* =============================================================
   ✎  EVERYTHING YOU NEED TO PERSONALISE LIVES IN THIS FILE.
   -------------------------------------------------------------
   • Text: replace any string. Chinese works everywhere
     (the handwriting font falls back to "Long Cang").
   • Photos: drop files into /photos and put the path in `src`,
     e.g. { src: "photos/first-climb.jpg", label: "first climb" }.
     Leave `src` empty and a soft placeholder shows the label instead.
   • Arrays (film frames, places, coupons, cake layers…) can be
     longer or shorter — the scenes adapt.
   ============================================================= */

window.BIRTHDAY = {
  her: "Zoe",
  me: "Tina",
  age: "24",                       // ✎ the big number on the cake
  birthdayDate: "2026-11-30",      // used on the lock screen + boarding pass
  music: "",                       // optional: a full song file, e.g. "audio/our-song.mp3"
  musicLoop: "",                       // "" = her song’s melody played softly (no singing). Or a clip, e.g. "audio/try/clip-A.m4a"

  /* 1 ─ torn kraft-paper opening */
  intro: {
    big1: "A GIFT",
    big2: "FOR YOU",
    hand: "I wanted to give you something…",
    cta: "tap to tear it open",
  },

  /* 2 ─ birthday cake + wish */
  cake: {
    title: "Happy Birthday",
    photo: { src: "photos/web/IMG_4880.jpg", label: "Zoe", pos: "50% 31%", zoom: 2.6 },   // round portrait; pos = focus point, zoom = how close
    wish: ["Close your eyes,", "and make a wish."],
    wishing: "✦  take your time  ✦",
    blow: ["Wish made!", "Now — blow out the candles."],
    after: ["Happy 24th birthday, Zoe.", "Here’s to every birthday after this one — together."],   // draft — say it your way
    replay: "↺ play it again",
    note: "the last one. close your eyes and make a wish.",
    next: "next: a cake made of words",
  },

  /* 3 ─ instant camera */
  camera: {
    prompt: ["Birthday girl,", "tap the shutter ↘"],
    photo: { src: "photos/web/IMG_2985.jpg", label: "today’s birthday girl", pos: "16% 0%", zoom: 1.8 },
    dress: ["Pretty. Let’s dress you up a little —", "drag the stickers onto the photo."],
    done: "perfect.",
    next: "next: a toast",
  },

  /* 4 ─ toast */
  toast: {
    photo: { src: "photos/web/IMG_3621.jpg", label: "us", pos: "50% 40%" },   // the framed photo of you two
    prompt: "raise your glass — drag it over to clink",
    line1: "Happy birthday, my girl",
    line2: "cheers! 干杯！",
    next: "next: our everyday",
  },

  /* 5 ─ film roll */
  film: {
    title: "This roll is our everyday.",
    hint: "pull the film out ⟶  (or tap)",
    tapHint: "tap a frame to develop it",
    frames: [                                   // story order, oldest first. date = the orange stamp on the frame
      { src: "photos/web/IMG_7986.jpg", date: "’25 9 21", label: "first outdoor climb", pos: "50% 40%",
        caption: "Our first time climbing outdoors together. You were so nice, so patient, and you kept encouraging me." },
      { src: "photos/web/IMG_0063.jpg", date: "’25 10 12", label: "night out", pos: "50% 30%",
        caption: "The first time we went out clubbing together — and the first time we held hands." },
      { src: "photos/web/IMG_2194.jpg", date: "’26 2 17", label: "new year", pos: "50% 45%",
        caption: "Fast forward: we’re together. You came back from China, and we spent the New Year side by side." },
      { src: "photos/web/IMG_2713.jpg", date: "’26 3 13", label: "us", pos: "50% 40%",
        caption: "Not sure you remember this one — it’s the day you told me you even love my little belly." },
      { src: "photos/web/guitar.mp4", poster: "photos/web/guitar.jpg", date: "’26 3 15", label: "your song", pos: "50% 25%",
        caption: "The song you wrote for me. I still remember every bit of it, and it’s still so beautiful." },
      { src: "photos/web/pasted-0315.jpg", date: "’26 3 15", label: "sunset", pos: "50% 30%",
        caption: "Watching the sunset together. It was freezing, so we just held on to each other the whole time." },
      { src: "photos/web/IMG_2786.jpg", date: "’26 3 21", label: "rave", pos: "50% 45%",
        caption: "Our rave night. We had a little fight — but it only showed me how much you care." },
      { src: "photos/web/15949.jpg", date: "’26 3 29", label: "snow trip", pos: "50% 35%",
        caption: "Our snow trip. You kept checking that I was having fun and never getting cold." },
      { src: "photos/web/IMG_3087.jpg", date: "’26 4 26", label: "my room", pos: "50% 25%",
        caption: "So many hours in my room. Sometimes you’re my little baby, and I just want to take care of you." },
      { src: "photos/web/IMG_3621.jpg", date: "’26 6 11", label: "city walk", pos: "50% 45%",
        caption: "Slow city walks, just the two of us." },
      { src: "photos/web/IMG_4431.jpg", date: "’26 8 1", label: "Daniel Caesar", pos: "50% 40%",
        caption: "Daniel Caesar. I’d sprained my ankle, but we still made it there — and it was such a good night." },
      { src: "photos/web/IMG_4522.jpg", date: "’26 8 1", label: "us", pos: "50% 40%",
        caption: "And so much more of us, just spending time together." },
      { src: "photos/web/IMG_5009.jpg", date: "’26 9 16", label: "long distance", pos: "50% 50%",
        caption: "Then long distance: me working, you studying. Different cities, still us." },
      { src: "photos/web/halloween.mp4", poster: "photos/web/halloween.jpg", date: "’26 10 31", label: "Halloween", pos: "50% 40%",
        caption: "Halloween: a taco and a pizza, being silly together, and tacos from the truck. Such a good night." },
      { src: "photos/web/IMG_5716.jpg", date: "’26 11 26", label: "chef", pos: "50% 35%",
        caption: "And now you’re the chef. You cook me so many good meals — I notice every one, and I’m so grateful." },
    ],
    emptyCaption: "This frame is still empty — let’s go take it together.",
    done: "This roll is ours. Plenty of film left.",
    next: "next: places",
  },

  /* 6 ─ travel map */
  map: {
    prompt: "Places we’ve been — tap the plane",
    again: "tap the plane — next stop",
    places: [                                   // in date order; lat/lon came from the photos’ GPS
      {
        name: "Rumney, NH", lat: 43.80, lon: -71.84, date: "Sept 2025 · June 2026",
        caption: "Climbing trips up north, once in the fall and again in June.",
        photos: [{ src: "photos/web/IMG_4817.jpg", label: "Rumney", pos: "50% 40%" }, { src: "photos/web/IMG_3699.jpg", label: "Rumney", pos: "50% 30%" }],
      },
      {
        name: "Boston beaches", lat: 42.42, lon: -70.97, date: "Feb · June 2026",
        caption: "Sparklers on Revere Beach for Lunar New Year, then Nahant Beach in June.",
        photos: [{ src: "photos/web/IMG_9531.jpg", label: "Revere", pos: "50% 60%" }, { src: "photos/web/IMG_3641.jpg", label: "Nahant", pos: "50% 60%" }],
      },
      {
        name: "Philadelphia", lat: 39.95, lon: -75.16, date: "April 2026",
        caption: "Philly, to celebrate my birthday — with cake, and with you.",
        photos: [{ src: "photos/web/IMG_2985.jpg", label: "Philly", pos: "50% 30%" }, { src: "photos/web/IMG_3045.jpg", label: "Philly", pos: "40% 45%" }],
      },
      {
        name: "Florida", lat: 28.47, lon: -81.47, date: "July 2026",
        caption: "Our first longer trip together. I was a little nervous we’d fight — but we kept cheering each other up. It wasn’t a perfect trip, and that’s exactly why I love it: we learned how to look after each other, and even when we were tired, we still found a way to have fun.",
        photos: [{ src: "photos/web/IMG_4241.jpg", label: "Daytona", pos: "60% 35%" }, { src: "photos/web/IMG_4330.jpg", label: "Orlando", pos: "50% 40%" }, { src: "photos/web/30337.jpg", label: "Orlando", pos: "40% 50%" }],
      },
      {
        name: "Myrtle Beach", lat: 33.69, lon: -78.88, date: "Sept 2026",
        caption: "My first visit after you moved to Durham for your master’s. You were so busy and stressed, with headaches, and you still planned this whole trip for us. Little fights and all, it was a great day.",
        photos: [{ src: "photos/web/IMG_5109.jpg", label: "SkyWheel", pos: "35% 50%" }],
      },
      {
        name: "NC State Fair", lat: 35.79, lon: -78.71, date: "Oct 24, 2026",
        caption: "Visiting you again. I loved this day — all the silly fair games, being goofy together, and feeling like nothing else mattered.",
        photos: [{ src: "photos/web/IMG_5418.jpg", label: "fair", pos: "50% 55%" }, { src: "photos/web/IMG_5445.jpg", label: "fair", pos: "50% 40%" }],
      },
      {
        name: "Las Vegas · Red Rock", lat: 36.17, lon: -115.14, date: "coming up next",
        caption: "To be continued… Red Rock is waiting for us.",
        photos: [{ src: "", label: "coming soon" }],
      },
    ],
    passHint: "tear off the stub",
    nextStop: { title: "Next stop", place: "wherever you want to go", note: "Every trip after this one — let’s keep flying together." },   // ✎ the boarding pass goes FROM the last place TO “? ? ?” — tell me a destination to fill in
    next: "next: feeling lucky?",
  },

  /* 6½ ─ bouldering wall: tap the holds of her route, top it out */
  climb: {
    color: "#ec4f8c",                           // the route’s hold colour
    length: 10,                                 // number of holds on the route (it’s re-generated every visit)
    prompt: ["Project V24 — set by Tina.", "Chalk up first ↓"],
    routeHint: ["Pink holds only. Climb to the 24 balloon!", "Big jugs = rest. Tiny crimps pump you out fast."],
    startFirst: "start on the START hold",
    dragTip: "drag a hand onto it",
    oneHand: "that’s your only hand on!",
    offRoute: "off route! pink ones only",
    jugTip: "jug! hang here to rest",
    crimpTip: "crimp — move fast!",
    pumped: "pumped out! 手酸了",
    fell: "fell! chalk up, try again",
    match: ["Last move —", "both hands on the top!"],
    pumpSeconds: 3.5,                           // one hand on a normal hold
    crimpSeconds: 1.9,                          // one hand on a crimp
    skipAfterFalls: 3,
    skip: "skip — I know you’d send it",
    sent: "SENT!",
    grade: "Project V24 · set by Tina",
    after: ["Sent. Of course you did.", "Every climb after this one — I want to be right there with you."],
    next: "next: same wavelength?",
  },

  /* 6¾ ─ Wavelength-style dial: set the needle where the clue points */
  wavelength: {
    prompt: ["How well do you know me?", "Set the needle on my answer."],
    clueLabel: "Tina’s question",
    roundLabel: "QUESTION",
    lock: "lock it in",
    maxTries: 1,                                // 1 = reveal right after her first guess, no hints
    moreLeft: "hmm… a little more toward “{side}”",
    moreRight: "hmm… a little more toward “{side}”",
    hit: "Same wavelength ♥",
    bullseye: "BULLSEYE. You know me too well.",
    closeEnough: "Not quite — here’s mine:",
    rounds: [                                   // ✎ target = where YOUR answer is: 0 = far left, 100 = far right
      { left: "me, obviously", right: "you, obviously", clue: "Who’s the better climber? Be honest.", target: 96,
        reveal: "It’s you. I’m basically your hype girl with a chalk bag." },
      { left: "top", right: "bottom", clue: "Me. You know what I mean 👀", target: 85,
        reveal: "Yep. And we both know who’s in charge here 😏" },
      { left: "something cute & tiny", right: "something you’ll play for 100 hours", clue: "Last one: guess your birthday present.", target: 92,
        reveal: "Want to see if you’re right?" },
    ],
    after: ["Okay, time to find out…"],
    next: "next: someone’s at the door",
  },

  /* 7 ─ scratch-off ticket */
  lottery: {
    prompt: "Three birthday wishes for you — scratch them open.",
    title: "3 WISHES",
    sub: "birthday edition · all guaranteed",
    prizes: ["easy sends all year", "no more headaches", "every trip you want"],   // ✎ your wishes for her
    stamp: "GRANTED ✓",
    after: "I’ll do everything I can to make all three happen.",
    next: "next: one more game",
  },

  /* 8 ─ slot machine with coupons */
  jackpot: {
    prompt: "One more game — pull the lever.",
    coupons: [                                   // ✎ real promises she can redeem
      { title: "Fly-to-you pass", desc: "If you need me, I’ll fly over. No questions, no waiting for a better week." },
      { title: "You’re-right card", desc: "Hand this over mid-argument and I’ll say “you’re right” — and mean it." },
      { title: "Your-day voucher", desc: "Food, plans, playlist, where we go. One whole day, your call." },
    ],
    pullsLeft: "pulls left",
    after: "All prizes are yours. Redeemable any time, no expiry.",
    next: "next: how well do you know me?",
  },

  /* 9 ─ childhood photos (plays right after the gift tag) */
  littleUs: {
    prompt: "Before we knew each other…",
    hint: "drag us together",
    her: { src: "photos/web/little-zoe.jpg", pos: "44% 38%", zoom: 1.7, label: "Baby Zoe", caption: "Baby Zoe" },     // childhood photos (placeholder shows until the file exists)
    me: { src: "photos/web/little-tina.jpg", pos: "30% 30%", zoom: 2, label: "Baby Tina", caption: "Baby Tina" },
    after: ["Two little kids,", "who found each other one day."],
    next: "next: our everyday",
  },

  /* 10 ─ cake made of torn paper notes */
  letterCake: {
    prompt: "再给你做一个蛋糕——用我想对你说的话做的。点一点这些小纸片。",
    tapHint: "点一点纸片",
    layers: [                                    // bottom → top. title 写在蛋糕层上，text 是那一段信 — ✎ 随时改成你自己的话
      { color: "#9a8fcf", title: "我们是怎么开始的",
        text: "Zoe，24 岁生日快乐！一年前，你回复了一个陌生人找攀岩搭子的帖子。那时候我完全没想到，就是这么一条回复，后来变成了我生活里最好的那部分。" },
      { color: "#d9474f", title: "我喜欢你的地方",
        text: "我好喜欢你什么都会注意到——我冷不冷、玩得开不开心、有没有好好吃饭。你总是把这些小细节都照顾到，让我第一次知道，被一个人这样放在心上是什么感觉。" },
      { color: "#efd36a", title: "吵架的时候",
        text: "我们有时候也会吵架。但每一次，我们最后都会回到彼此身边，吵完我也会更懂你一点。我真的觉得，我们是在一点点变得更坚定，而不是越走越远。" },
      { color: "#8fbf72", title: "关于距离",
        text: "现在好多事情都说不准——异地、工作、学业，还有以后会怎么样。但我不怕。不管遇到什么，我们就手牵着手，一起慢慢闯过去。" },
      { color: "#f0a7b6", title: "新的一岁",
        text: "希望 24 岁的你被世界温柔对待：少一点头疼，多睡一会儿，想 send 的线都 send 掉，想去的地方都去。还有，只要你需要我，我一定都在。" },
    ],
    candle: "划一根火柴，点亮蜡烛 →",
    finalLines: ["生日快乐，宝贝。", "谢谢你陪我走过这一年。", "最后——许个愿吧。"],
    next: "next: make a wish",
  },

  /* 11 ─ the real gift */
  gift: {
    lines: ["Ding dong —", "your gift is here."],
    note: {
      title: "P.S.",
      lines: [
        "It’s a PS5 🎮",
        "Now you can finally play GTA 6.",
      ],
      sign: "— Tina",
    },
    next: "next: a letter for you",
  },
};
