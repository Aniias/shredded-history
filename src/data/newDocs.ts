import { DocumentCategory } from '../types';

export interface PictureDoc {
  id: string;
  category: DocumentCategory;
  title: string;
  author: string;
  recipient: string;
  year: string;
  location: string;
  fact: string;
  note: string;
}

const PD = (who: string) => `Public domain text. ${who}`;
const d = (
  id: string,
  category: DocumentCategory,
  title: string,
  author: string,
  recipient: string,
  year: string,
  location: string,
  fact: string,
  note: string
): PictureDoc => ({ id, category, title, author, recipient, year, location, fact, note });

/**
 * Full-page picture documents (public/images/docs/<id>.webp), built by tools/art.
 * Letters quote the public-domain original. Anything translated or shortened says so in its note.
 */
export const PICTURE_DOCS: PictureDoc[] = [
  // ---------------- Letters, telegrams, diaries ----------------
  d('lincoln-bedell-1860', 'historical', 'Should Lincoln Grow a Beard?', 'Abraham Lincoln', 'Grace Bedell, age 11', '1860', 'Springfield, Illinois', 'Eleven-year-old Grace Bedell told Lincoln that whiskers would win him votes. He doubted it in this reply, then grew the beard anyway and met her on his way to Washington.', PD('Abraham Lincoln to Grace Bedell, October 19, 1860.')),
  d('wright-telegram-1903', 'historical', 'Success, Four Flights', 'Orville Wright', 'Bishop Milton Wright', '1903', 'Kitty Hawk, North Carolina', 'The telegraph office got two things wrong: the longest flight lasted 59 seconds, not 57, and it spelled the sender “Orevelle”.', PD('Telegram of December 17, 1903.')),
  d('wilbur-1899', 'historical', 'An Enthusiast, Not a Crank', 'Wilbur Wright', 'The Smithsonian Institution', '1899', 'Dayton, Ohio', 'A bicycle maker with no degree asked the Smithsonian for reading about flight. They sent him pamphlets. He flew four years later.', PD('Wilbur Wright to the Smithsonian, May 30, 1899, shortened.')),
  d('twain-1897', 'historical', 'The Report of My Death', 'Mark Twain', 'A newspaper reporter', '1897', 'London', 'A reporter was sent to ask whether Twain was dying in London. This is the note he sent down. The famous “greatly exaggerated” only turned up in later retellings.', PD('Note of May 31, 1897, shortened.')),
  d('bell-1876', 'historical', 'Mr. Watson, Come Here', 'Alexander Graham Bell', 'Laboratory notebook', '1876', 'Boston', 'These were the first clear words ever sent by telephone. Watson, in the next room, heard them and came.', PD('Notebook entry of March 10, 1876. The sketch is our own.')),
  d('adams-1776', 'historical', 'Remember the Ladies', 'Abigail Adams', 'John Adams', '1776', 'Braintree, Massachusetts', 'John laughed the request off in his reply. American women waited another 144 years for the vote.', PD('Abigail Adams to John Adams, March 31, 1776, shortened.')),
  d('johnson-1755', 'historical', 'Help That Came Too Late', 'Samuel Johnson', 'Lord Chesterfield', '1755', 'London', 'Chesterfield ignored Johnson for seven years, then praised the finished Dictionary. This answer became the most famous snub in English letters.', PD('Samuel Johnson to Lord Chesterfield, February 7, 1755, shortened.')),
  d('keats-1819', 'historical', 'Three Summer Days', 'John Keats', 'Fanny Brawne', '1819', 'Newport, Isle of Wight', 'Keats was 23 when he wrote this. He died of tuberculosis less than two years later, and Fanny wore his ring for the rest of her life.', PD('John Keats to Fanny Brawne, July 1819, shortened.')),
  d('franklin-1789', 'historical', 'Death and Taxes', 'Benjamin Franklin', 'Jean-Baptiste Le Roy', '1789', 'Philadelphia', 'Franklin was 83 and wrote to a friend he had not heard from since the French Revolution began. The line about taxes outlived everything else in the letter.', PD('Benjamin Franklin to Jean-Baptiste Le Roy, November 13, 1789, shortened.')),
  d('scott-1912', 'historical', 'Message to the Public', 'Robert Falcon Scott', 'Whoever finds this', '1912', 'Ross Ice Shelf, Antarctica', 'Scott wrote this in his tent, eleven miles from a food depot. A search party found the notebook eight months later.', PD('Robert F. Scott, March 1912, shortened.')),
  d('carter-1922', 'historical', 'Wonderful Things', 'Howard Carter', 'The Tomb of Tut-ankh-Amen', '1922', 'Valley of the Kings, Egypt', 'Carter had searched for years and his sponsor was ready to stop. A water boy is said to have found the first step.', PD('Howard Carter, published 1923, shortened. The sketch is our own.')),
  d('faraday-1849', 'historical', 'Nothing Is Too Wonderful', 'Michael Faraday', 'Laboratory diary', '1849', 'Royal Institution, London', 'Faraday, a blacksmith’s son who left school at 13, was trying to link gravity and electricity that day. He failed, and wrote this instead.', PD('Diary entry of March 19, 1849.')),
  d('dickinson-1862', 'historical', 'Is My Verse Alive?', 'Emily Dickinson', 'Thomas W. Higginson', '1862', 'Amherst, Massachusetts', 'She sent four poems with this note to a stranger. Fewer than a dozen of her nearly 1,800 poems were printed while she lived.', PD('Emily Dickinson to T. W. Higginson, April 15, 1862, shortened.')),
  d('emerson-1855', 'historical', 'The Start of a Great Career', 'Ralph Waldo Emerson', 'Walt Whitman', '1855', 'Concord, Massachusetts', 'Whitman was unknown and had paid for the book himself. He printed Emerson’s private praise on the next edition without asking.', PD('R. W. Emerson to Walt Whitman, July 21, 1855, shortened.')),
  d('columbus-1493', 'historical', 'News from Across the Sea', 'Christopher Columbus', 'The Spanish court', '1493', 'At sea, off the Azores', 'The printed letter ran through many editions across Europe within a few years, one of the first news stories to spread by printing press.', PD('From the nineteenth-century English translation by R. H. Major.')),
  d('pliny-79', 'historical', 'The Cloud over Vesuvius', 'Pliny the Younger', 'Tacitus', 'c. AD 106', 'Misenum, Italy', 'Pliny watched Vesuvius bury Pompeii when he was 17. Volcanologists still call this kind of eruption “Plinian”.', PD('Letters VI.16, from the eighteenth-century Melmoth translation, shortened.')),
  d('severa-100', 'historical', 'A Birthday Invitation', 'Claudia Severa', 'Sulpicia Lepidina', 'c. AD 100', 'Vindolanda, Roman Britain', 'The last lines are among the oldest surviving Latin written by a woman’s own hand. The wooden sheet is thinner than a postcard.', 'Ancient text. English version written for this game.'),
  d('eanasir-1750', 'historical', 'The First Bad Review', 'Nanni', 'Ea-nasir, copper merchant', 'c. 1750 BC', 'Ur, Mesopotamia', 'This is the oldest known customer complaint. More angry tablets turned up in the same house, so Ea-nasir seems to have kept them.', 'Ancient text, shortened. English version written for this game; the wedges are decorative.'),
  d('amundsen-1910', 'historical', 'Proceeding Antarctic', 'Roald Amundsen', 'Captain Robert F. Scott', '1910', 'Sent to Melbourne', 'Almost everyone, most of his crew included, had thought Amundsen was sailing north. These few words told Scott he was in a race.', PD('Telegram of October 1910. Sources give slightly different wording.')),
  d('cable-1858', 'historical', 'Two Continents United', 'The Atlantic Telegraph Company', 'America', '1858', 'Valentia to Trinity Bay', 'New York celebrated so hard that fireworks set City Hall on fire. The cable failed within weeks.', PD('First official cable message, August 16, 1858.')),
  d('machiavelli-1513', 'historical', 'Evenings with the Ancients', 'Niccolò Machiavelli', 'Francesco Vettori', '1513', 'Sant’Andrea, near Florence', 'Machiavelli had been fired, jailed and sent to the country. This same letter mentions a little book he was finishing: The Prince.', 'Public domain original, shortened. English version written for this game.'),
  d('jefferson-1815', 'historical', 'I Cannot Live Without Books', 'Thomas Jefferson', 'John Adams', '1815', 'Monticello, Virginia', 'He had just sold his 6,487 books to Congress to replace a library burned in war. Then he started buying books again.', PD('Thomas Jefferson to John Adams, June 10, 1815.')),
  d('darwin-gray-1860', 'historical', 'The Peacock’s Feather', 'Charles Darwin', 'Asa Gray', '1860', 'Down House, Kent', 'A showy tail helps no bird survive, so it bothered Darwin badly. His answer, that peahens choose it, took eleven more years to publish.', PD('Charles Darwin to Asa Gray, April 3, 1860, shortened.')),
  d('cook-1774', 'historical', 'As Far as Man Can Go', 'James Cook', 'Ship’s journal', '1774', 'Southern Ocean, 71° South', 'Cook turned back at the ice without seeing land. He was about 120 kilometres from Antarctica.', PD('Journal entry of January 30, 1774, shortened.')),
  d('clark-1805', 'historical', 'Ocian in View!', 'William Clark', 'Expedition journal', '1805', 'Columbia River', 'It was really the wide river mouth; the open Pacific was still about 20 miles away. Clark spelled “ocean” in several different ways.', PD('Journal of William Clark, November 7, 1805, original spelling.')),
  d('muir-1873', 'historical', 'The Mountains Are Calling', 'John Muir', 'Sarah Muir Galloway', '1873', 'Yosemite Valley, California', 'The famous half is on mugs and T-shirts. The second half is about getting back to work.', PD('John Muir to his sister, September 3, 1873.')),
  d('morse-1844', 'historical', 'What Hath God Wrought', 'Samuel Morse', 'Alfred Vail', '1844', 'Washington to Baltimore', 'Annie Ellsworth, the young daughter of a friend, chose the words from the Bible. They travelled about 60 kilometres in an instant.', PD('First message on the Washington–Baltimore line, May 24, 1844.')),

  // ---------------- Real photographs ----------------
  d('photo-cat', 'photograph', 'A Cat in 24 Pictures', 'Eadweard Muybridge', 'Animal Locomotion', '1887', 'Philadelphia', 'Muybridge lined up cameras with trip shutters to freeze animals in motion. Films were born from pictures like these.', 'Public domain photograph. Getty Open Content Program. Album page is our own.'),
  d('photo-plane', 'photograph', 'Airplane from Above', 'Fedele Azari', 'Aerial photograph', '1914–1929', 'Italy', 'Azari was a pilot and a Futurist who also invented “aerial theatre”, stunt flying performed like a play.', 'Public domain photograph. Getty Open Content Program.'),
  d('photo-acanthus', 'photograph', 'Bear’s Breeches', 'Karl Blossfeldt', 'Plant study', '1928', 'Berlin', 'Blossfeldt built his own camera and photographed plants for 30 years as models for his sculpture students.', 'Public domain photograph. Getty Open Content Program.'),
  d('photo-allium', 'photograph', 'A Garlic Flower, Magnified', 'Karl Blossfeldt', 'Plant study', '1928', 'Berlin', 'His book of plant close-ups made him famous at 63. He had never trained as a photographer.', 'Public domain photograph. Getty Open Content Program.'),
  d('photo-canyon', 'photograph', 'Camp 8, Black Cañon', 'Timothy O’Sullivan', 'Wheeler Survey', '1871', 'Colorado River', 'The dark box on the boat was his darkroom. Each glass plate had to be coated, exposed and developed before it dried.', 'Public domain photograph. Getty Open Content Program.'),
  d('photo-nagasaki', 'photograph', 'Boats at Nagasaki', 'Felice Beato', 'Views of Japan', 'c. 1865', 'Nagasaki, Japan', 'Japan had opened its ports only a few years before. Beato’s prints were how many Europeans first saw the country.', 'Public domain photograph. Getty Open Content Program.'),
  d('photo-alps', 'photograph', 'The Alps in Carbon', 'Adolphe Braun', 'Landscape album', 'c. 1865–1870', 'The Alps', 'Braun printed with carbon instead of silver, so his mountains have not faded in 150 years.', 'Public domain photograph. Getty Open Content Program. Album page is our own.'),
  d('photo-sheep', 'photograph', 'A March Pastoral', 'Peter Henry Emerson', 'Pictures of East Anglian Life', '1888', 'Suffolk, England', 'Emerson argued that a photograph should be a little soft, the way eyes really see. Critics were furious.', 'Public domain photograph. Getty Open Content Program. Album page is our own.'),
  d('photo-earth-day', 'photograph', 'Home, from Space', 'NASA', 'Blue Marble project', 'Satellite era', 'Low Earth orbit', 'No single photo looks like this. Months of satellite passes are stitched together so that no cloud hides the land.', 'Rendered for this game from public domain NASA imagery.'),
  d('photo-earth-night', 'photograph', 'Europe after Dark', 'NASA', 'Night lights', 'Satellite era', 'Low Earth orbit', 'The thin bright line in the lower right is the Nile, where most of Egypt lives.', 'Rendered for this game from public domain NASA imagery.'),
  d('photo-hubble', 'photograph', 'Every Speck Is a Galaxy', 'NASA / ESA', 'Hubble deep field', '2012', 'Hubble Space Telescope', 'This patch of sky is far smaller than the full Moon. It holds thousands of galaxies.', 'NASA / ESA image, free to use.'),

  // ---------------- Maps and skies ----------------
  d('map-treasure', 'map', 'Isle of Lost Letters', 'Unknown pirate', 'The next captain', 'undated', 'Somewhere warm', 'Real pirates almost never buried treasure. The idea comes mostly from one novel, Treasure Island.', 'Original map drawn for this game.'),
  d('map-hemispheres', 'map', 'A New Map of the World', 'The Archive', 'Navigators', 'after 17th-century style', 'Two hemispheres', 'Mapmakers loved two circles because a globe cannot be flattened without tearing. Every world map bends the truth somewhere.', 'Original map drawn for this game.'),
  d('map-magellan', 'map', 'Once Around the World', 'The Archive', 'Magellan and Elcano', '1519–1522', 'Seville to Seville', 'About 240 men sailed and 18 came home on the Victoria. Magellan was not one of them.', 'Original map drawn for this game.'),
  d('map-beagle', 'map', 'Voyage of the Beagle', 'The Archive', 'Charles Darwin', '1831–1836', 'South America', 'The trip was planned for two years and took nearly five. Darwin was seasick for much of it.', 'Original map drawn for this game.'),
  d('map-silkroad', 'map', 'The Silk Road', 'The Archive', 'Merchants', '2nd c. BC – 15th c.', 'Chang’an to Constantinople', 'Few people ever travelled all of it. Goods changed hands from town to town, and Tabriz was one of the great markets on the way.', 'Original map drawn for this game.'),
  d('map-southpole', 'map', 'Race to the South Pole', 'The Archive', 'Amundsen and Scott', '1911–1912', 'Antarctica', 'Amundsen arrived 34 days before Scott. His dogs made a big difference.', 'Original map drawn for this game.'),
  d('map-orient', 'map', 'Night Train to the Bosphorus', 'The Archive', 'Passengers', '1889', 'Paris to Constantinople', 'From 1889 you could ride from Paris to Constantinople without leaving the rails, in about three days.', 'Original map drawn for this game.'),
  d('sky-north', 'map', 'The Northern Sky', 'The Archive', 'Stargazers', 'any clear night', 'Above the equator', 'All these stars turn around one that barely moves: Polaris, at the tip of the Little Bear.', 'Drawn for this game from real star positions.'),
  d('sky-south', 'map', 'The Southern Sky', 'The Archive', 'Sailors', 'any clear night', 'Below the equator', 'There is no bright pole star in the south. Sailors used the Southern Cross to find the way.', 'Drawn for this game from real star positions.'),
  d('sky-orion', 'map', 'Orion the Hunter', 'The Archive', 'Stargazers', 'winter evenings', 'Seen from almost everywhere', 'Orion’s red shoulder, Betelgeuse, is so big that it would swallow Mars if it sat where the Sun is.', 'Drawn for this game from real star positions.'),

  // ---------------- Posters ----------------
  d('poster-moon', 'poster', 'Weekend Trips to the Moon', 'The Archive', 'Tourists', 'any day now', 'Launch pad', 'People drew Moon tourism posters long before rockets existed. Jules Verne sent his travellers there in 1865.', 'Original poster made for this game.'),
  d('poster-paris-1889', 'poster', 'Paris, 1889', 'The Archive', 'Visitors', '1889', 'Champ de Mars, Paris', 'The tower was meant to stand for 20 years. Its use as a radio mast saved it.', 'Original poster made for this game.'),
  d('poster-liner', 'poster', 'Five Days to New York', 'The Archive', 'Passengers', '1930s style', 'North Atlantic', 'The fastest liner held a prize called the Blue Riband. By the late 1930s a crossing took under four days.', 'Original poster made for this game.'),
  d('poster-ski', 'poster', 'Winter in the Alps', 'The Archive', 'Skiers', '1930s style', 'The Alps', 'Alpine winter holidays are said to have started in 1864 with a hotel owner’s bet that English guests would enjoy the sun.', 'Original poster made for this game.'),
  d('poster-airshow', 'poster', 'Grand Air Meeting', 'The Archive', 'The public', '1909', 'Reims, France', 'The first great air race was held at Reims in 1909. Glenn Curtiss won at about 75 km/h.', 'Original poster made for this game.'),
  d('poster-nile', 'poster', 'Up the Nile', 'The Archive', 'Travellers', '1920s style', 'Cairo to Luxor', 'The Nile flows north but the wind blows south, so boats could drift one way and sail the other.', 'Original poster made for this game.'),
  d('poster-circus', 'poster', 'One Night Only', 'The Archive', 'The whole town', '1900s style', 'The empty field', 'Circuses pasted up thousands of posters before a show. Hardly any survive, because rain took them.', 'Original poster made for this game.'),

  // ---------------- Drafting sheets ----------------
  d('plan-flyer', 'blueprint', 'Plan of the Flying Machine', 'After the Wright brothers', 'Workshop', '1903', 'Kitty Hawk, North Carolina', 'The Flyer cost less than a thousand dollars. The brothers built the engine too, because nobody would sell them one light enough.', 'Original drawing made for this game.'),
  d('plan-tower', 'blueprint', 'Plan of the Iron Tower', 'After Eiffel’s office', 'Site foreman', '1887', 'Paris', 'About 18,000 iron parts were drawn one by one before building began. They fitted.', 'Original drawing made for this game.'),
  d('plan-locomotive', 'blueprint', 'Express Locomotive', 'Works office', 'Engine shop', '1876', 'Railway works', 'The numbers 4-4-0 count the wheels: four small in front, four big drivers, none behind.', 'Original drawing made for this game.'),
  d('plan-airscrew', 'blueprint', 'The Aerial Screw', 'After Leonardo da Vinci', 'Private notebook', 'c. 1489', 'Milan', 'Leonardo wrote from right to left. Hold this page to a mirror and you can read it.', 'Original drawing after Leonardo’s idea. Text freely adapted.'),
  d('plan-watch', 'blueprint', 'Inside a Pocket Watch', 'A master watchmaker', 'The apprentice', '1868', 'Workshop bench', 'A watch like this ticks five times a second, about 432,000 times a day.', 'Original drawing made for this game.'),
  d('plan-lighthouse', 'blueprint', 'The Lighthouse', 'Harbour board', 'The keeper', '1862', 'A rocky headland', 'Fresnel’s ring-shaped lens let a single oil lamp be seen more than 30 kilometres away.', 'Original drawing made for this game.'),

  // ---------------- Music and games ----------------
  d('music-ode', 'music', 'Ode to Joy', 'Ludwig van Beethoven', 'The Ninth Symphony', '1824', 'Vienna', 'Beethoven was deaf at the premiere. He was still turning pages when a singer turned him to face the clapping crowd.', 'Public domain melody, engraved for this game.'),
  d('music-elise', 'music', 'Für Elise', 'Ludwig van Beethoven', '“Elise”', '1810', 'Vienna', 'It was found and printed 40 years after his death. The original sheet has been lost since.', 'Public domain melody, engraved for this game.'),
  d('music-maman', 'music', 'Before It Was Twinkle', 'Traditional', 'French children', '1761', 'Paris', 'One tune carries “Twinkle, Twinkle, Little Star”, the alphabet song and “Baa, Baa, Black Sheep”.', 'Public domain melody, engraved for this game.'),
  d('chess-1851', 'music', 'The Immortal Game', 'Adolf Anderssen', 'Lionel Kieseritzky', '1851', 'London', 'Anderssen gave up his queen, both rooks and a bishop, then won with three small pieces. It was a friendly game in a break.', 'Public domain game record, diagram drawn for this game.'),
];

export interface Collection {
  id: string;
  title: string;
  blurb: string;
  accent: string;
  docs: string[];
  coins: number;
  hints: number;
}

/** Museum rooms: finish every document in a room to claim its reward. */
export const COLLECTIONS: Collection[] = [
  { id: 'flight', title: 'Learning to Fly', blurb: 'From a bicycle shop to the clouds', accent: '#3b82c4', docs: ['wilbur-1899', 'wright-telegram-1903', 'plan-flyer', 'photo-plane', 'poster-airshow', 'plan-airscrew'], coins: 120, hints: 2 },
  { id: 'wires', title: 'Hello? Hello?', blurb: 'How messages learned to travel', accent: '#2f8f83', docs: ['morse-1844', 'cable-1858', 'bell-1876', 'tesla-1899'], coins: 90, hints: 1 },
  { id: 'poles', title: 'Ends of the Earth', blurb: 'Ice, wind and stubborn people', accent: '#5b7fa6', docs: ['cook-1774', 'amundsen-1910', 'scott-1912', 'map-southpole'], coins: 90, hints: 1 },
  { id: 'sky', title: 'Looking Up', blurb: 'Stars, moons and galaxies', accent: '#5a56c9', docs: ['galileo-1610', 'sky-north', 'sky-south', 'sky-orion', 'photo-hubble', 'photo-earth-day', 'poster-moon'], coins: 140, hints: 2 },
  { id: 'women', title: 'In Her Own Hand', blurb: 'Women who wrote it down', accent: '#a3416e', docs: ['severa-100', 'elizabeth-1588', 'adams-1776', 'austen-1813', 'dickinson-1862', 'curie-1898'], coins: 120, hints: 2 },
  { id: 'heart', title: 'From the Heart', blurb: 'Love, friendship and family', accent: '#c0453c', docs: ['keats-1819', 'vangogh-1888', 'muir-1873', 'lincoln-1864'], coins: 90, hints: 1 },
  { id: 'cheek', title: 'Sharp Tongues', blurb: 'Complaints, jokes and comebacks', accent: '#b8791f', docs: ['eanasir-1750', 'johnson-1755', 'twain-1897', 'lincoln-bedell-1860', 'franklin-1789'], coins: 100, hints: 1 },
  { id: 'voyages', title: 'Over the Horizon', blurb: 'Journeys and the maps they made', accent: '#8a5a2b', docs: ['columbus-1493', 'map-magellan', 'map-beagle', 'map-silkroad', 'clark-1805', 'map-treasure'], coins: 120, hints: 2 },
  { id: 'camera', title: 'The First Cameras', blurb: 'Real photographs from the 1800s on', accent: '#6b6258', docs: ['photo-cat', 'photo-canyon', 'photo-nagasaki', 'photo-alps', 'photo-sheep', 'photo-acanthus', 'photo-allium'], coins: 140, hints: 2 },
  { id: 'music', title: 'Notes on Paper', blurb: 'Music, and the man who could not hear it', accent: '#7b4ba0', docs: ['beethoven-1802', 'music-ode', 'music-elise', 'music-maman'], coins: 90, hints: 1 },
  { id: 'walls', title: 'Poster Wall', blurb: 'Wish you were there', accent: '#d2622a', docs: ['poster-paris-1889', 'poster-liner', 'poster-ski', 'poster-nile', 'poster-circus', 'map-orient'], coins: 120, hints: 2 },
  { id: 'nature', title: 'Curious Minds', blurb: 'Questions that changed science', accent: '#4d7d43', docs: ['davinci-1482', 'pliny-79', 'faraday-1849', 'darwin-1859', 'darwin-gray-1860', 'carter-1922'], coins: 120, hints: 2 },
];
