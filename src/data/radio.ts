/**
 * The Radio's channels. Fahrenheit 52 plays its episode MP3s straight from
 * the f52a repo's GitHub Pages; the YouTube channels play a playlist
 * through the IFrame Player API, which reports titles and lengths itself.
 */

export interface Episode {
  week: number;
  title: string;
  /** Seconds, from the podcast feed. */
  duration: number;
}

/** Episode N is https://whatrocks.github.io/f52a/NN.mp3 (from the fahrenheit-52 repo's story front matter). */
export const f52Audio = (week: number) => `https://whatrocks.github.io/f52a/${String(week).padStart(2, '0')}.mp3`;

export const f52Episodes: Episode[] = [
  { week: 0, title: "The Leaves", duration: 260 },
  { week: 1, title: "The Key to Gramercy Park", duration: 512 },
  { week: 2, title: "The Other Last Blockbuster", duration: 540 },
  { week: 3, title: "The Ginny-Pigs Catch a Frog", duration: 464 },
  { week: 4, title: "The Young Adventures of Warren and Chuck", duration: 378 },
  { week: 5, title: "Flynn's Arrow", duration: 406 },
  { week: 6, title: "Re: Volt", duration: 518 },
  { week: 7, title: "Way Out of the Money", duration: 732 },
  { week: 8, title: "A Great Unkindness", duration: 202 },
  { week: 9, title: "The Secret of Skull Island", duration: 298 },
  { week: 10, title: "What Happened at Fort Crawley", duration: 550 },
  { week: 11, title: "A Hard Place", duration: 516 },
  { week: 12, title: "To Tell in the Dark", duration: 326 },
  { week: 13, title: "St. Pumpkinhead", duration: 530 },
  { week: 14, title: "The Weird", duration: 106 },
  { week: 15, title: "Eagle+", duration: 230 },
  { week: 16, title: "Gracie and the Green Night", duration: 214 },
  { week: 17, title: "Christmastime at Grant's Tomb", duration: 560 },
  { week: 18, title: "Marooned at Mile Rocks", duration: 758 },
  { week: 19, title: "Plastic Man on the Moon", duration: 272 },
  { week: 20, title: "The Correctives", duration: 550 },
  { week: 21, title: "Cuttyhunk", duration: 632 },
  { week: 22, title: "The Minus World", duration: 554 },
  { week: 23, title: "Voyager 3", duration: 314 },
  { week: 24, title: "Phony Tree", duration: 206 },
  { week: 25, title: "The Outer Beach", duration: 568 },
  { week: 26, title: "Writer's Blockchain", duration: 872 },
  { week: 27, title: "Latchkey 17", duration: 392 },
  { week: 28, title: "El C\u00f3digo de los Estados Unidos", duration: 485 },
  { week: 29, title: "We Built a Blimp", duration: 594 },
  { week: 30, title: "Pirate House", duration: 360 },
  { week: 31, title: "Twang", duration: 194 },
  { week: 32, title: "Thesaurus Green and the Case of the Walk-off Strikeout (Part 1)", duration: 266 },
  { week: 33, title: "Thesaurus Green and the Case of the Walk-off Strikeout (Part 2)", duration: 324 },
  { week: 34, title: "Evil Eyeball", duration: 708 },
  { week: 35, title: "Buddy", duration: 160 },
  { week: 36, title: "The Seminar", duration: 232 },
  { week: 37, title: "Will and the Turtle", duration: 202 },
  { week: 38, title: "It's the Smell", duration: 270 },
  { week: 39, title: "Tide Pool", duration: 127 },
  { week: 40, title: "Nibbles", duration: 520 },
  { week: 41, title: "V.R. as Gods", duration: 318 },
  { week: 42, title: "A Ladder in the Attic", duration: 318 },
  { week: 43, title: "The Hive", duration: 378 },
  { week: 44, title: "The Regular", duration: 250 },
  { week: 45, title: "A Whole Pear", duration: 113 },
  { week: 46, title: "Susan, She Who Does Wonders", duration: 444 },
  { week: 47, title: "Shimmer", duration: 472 },
  { week: 48, title: "The Last of the Knights Terrapin", duration: 414 },
  { week: 49, title: "What Did Ya Get?", duration: 154 },
  { week: 50, title: "Turing's Penpal", duration: 210 },
  { week: 51, title: "Offboarding", duration: 280 },
  { week: 52, title: "Everything You Ever Wanted", duration: 242 },
];

/** The CS Primer Show playlist on YouTube. */
export const csPrimerPlaylist = 'PL4E4jY21e9ntlbxBV1rUU3b8HWldkUTz2';

/**
 * Money Back Guarantee*'s playlist: the list= part of its URL. If YouTube
 * can't load it, the channel falls back to these videos.
 */
export const mbgPlaylist = 'PLL8_iGVHCQc8';
export const mbgVideos = ['jKuIO9XvSKI', 'PkiwIzlOOww'];
