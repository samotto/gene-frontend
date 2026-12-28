// A fictional family for /joshtest/. Nobody here is real. It is deliberately
// awkward: thirteen generations with remarriage, divorce, adoption, cousin
// marriages, twins, infant deaths, unknown parents and patchy records, so the
// tree gets exercised on the hard cases before real families hit them.
import { addNews, addStories } from './stories'
import type { DataResponse, Event, Location, Person } from '../../src/types/models'

type Opt = { mid?: string, nick?: string, maiden?: string, b?: string, d?: string, dad?: Person, mom?: Person, note?: string }

export function buildFamily(): DataResponse {
  const persons: Person[] = [], events: Event[] = [], locations: Location[] = []
  let count = 0
  const id = () => '00000000-0000-4000-8000-' + String(++count).padStart(12, '0')
  function P(first: string, last: string, o: Opt = {}) {
    const person: Person = { id: id(), first_name: first, last_name: last, middle_name: o.mid ?? '', nickname: o.nick ?? '',
      dob: o.b ?? '', dod: o.d ?? '', dadId: o.dad?.id ?? '', momId: o.mom?.id ?? '', note: o.note ?? '' }
    if (o.maiden) person.maiden_name = o.maiden
    persons.push(person)
    return person
  }
  function L(name: string, city: string, state: string) {
    const location: Location = { id: id(), name, city, state }
    locations.push(location)
    return location
  }
  function E(type: string, p: Person, date = '', o: { o?: Person, loc?: Location, note?: string } = {}) {
    events.push({ id: id(), type, date, pId: p.id, oId: o.o?.id ?? '', locId: o.loc?.id ?? '', note: o.note ?? '' })
  }
  function wed(a: Person, b: Person, date = '', o: { div?: string, loc?: Location, note?: string } = {}) {
    E('Marriage', a, date, { o: b, loc: o.loc, note: o.note })
    if (o.div) E('Divorce', a, o.div, { o: b })
  }
  const adopt = (child: Person, parent: Person, date: string, note = '') => E('Adopted By', child, date, { o: parent, note })

  const farm = L('Ashgrove Farm', 'Wethersfield', 'Connecticut')
  const chapel = L('St. Brigid’s Chapel', 'Wethersfield', 'Connecticut')
  const harbor = L('Port of New York', 'New York', 'New York')
  const mill = L('Achterberg Mill', 'Kinderhook', 'New York')
  const city = L('Lakeview Hospital', 'Chicago', 'Illinois')
  const coast = L('Mission Bay', 'San Diego', 'California')

  // Generation 1
  const ezekiel = P('Ezekiel', 'Ashgrove', { b: '1702', d: '1771-11-02', note: 'Founder of Ashgrove Farm. Birth date known only to the year.' })
  const temperance = P('Temperance', 'Holloway', { b: '1706', d: '1735-03-19', note: 'Died in childbirth with Thaddeus.' })
  const prudence = P('Prudence', 'Vane', { b: '1721-06-01', d: '1790' })
  wed(ezekiel, temperance, '1726', { loc: chapel })
  E('Move', ezekiel, '1725', { loc: farm, note: 'Cleared the land that became the farm.' })
  wed(ezekiel, prudence, '1750-05-12', { loc: chapel, note: 'Second marriage, fifteen years a widower.' })
  const anders = P('Anders', 'Lindqvist', { b: '1730', d: '1799', note: 'Arrived from Gothenburg.' })
  const ingrid = P('Ingrid', '', { b: '1734', d: '1788', note: 'No family name recorded.' })
  wed(anders, ingrid, '1756')
  E('Move', anders, '1754', { loc: harbor, note: 'Emigrated from Sweden.' })

  // Generation 2
  const josiah = P('Josiah', 'Ashgrove', { b: '1728-02-14', d: '1801-08-30', dad: ezekiel, mom: temperance })
  P('Mercy', 'Ashgrove', { b: '1731-04-02', d: '1733-01-11', dad: ezekiel, mom: temperance, note: 'Died of smallpox, aged one.' })
  const thaddeus = P('Thaddeus', 'Ashgrove', { b: '1735-03-19', d: '1812', dad: ezekiel, mom: temperance })
  P('Patience', 'Ashgrove', { b: '1753-09-09', d: '1840-12-25', dad: ezekiel, mom: prudence, note: 'Half-sister to Josiah and Thaddeus, 25 years younger. Never married.' })
  const abigail = P('Abigail', 'Whitlock', { b: '1733', d: '1795' })
  const constance = P('Constance', 'Farrow', { b: '1740', d: '1766-07-04', note: 'Died of childbed fever.' })
  wed(josiah, abigail, '1755-10-01', { loc: chapel })
  wed(thaddeus, constance, '1762')
  const karin = P('Karin', 'Lindqvist', { b: '1759-01-20', d: '1838', dad: anders, mom: ingrid })
  const lars = P('Lars', 'Lindqvist', { b: '1762', d: '1810', dad: anders, mom: ingrid })

  // Generation 3
  const nathaniel = P('Nathaniel', 'Ashgrove', { b: '1756-07-07', d: '1831-02-02', dad: josiah, mom: abigail })
  const hannah = P('Hannah', 'Ashgrove', { b: '1758-11-30', d: '1846', dad: josiah, mom: abigail })
  const silas = P('Silas', 'Ashgrove', { b: '1761-05-05', d: '1777-10-07', dad: josiah, mom: abigail, note: 'Twin of Simeon. Killed at sixteen, Saratoga.' })
  P('Simeon', 'Ashgrove', { b: '1761-05-05', d: '1849', dad: josiah, mom: abigail, note: 'Twin of Silas. Outlived him by 72 years.' })
  E('Enlist', silas, '1777-04', { note: 'Lied about his age.' })
  const obadiah = P('Obadiah', 'Ashgrove', { b: '1763-12-12', d: '1829', dad: thaddeus, mom: constance })
  P('Ruth', 'Ashgrove', { b: '1766-07-01', d: '1766-07-20', dad: thaddeus, mom: constance, note: 'Lived nineteen days.' })
  wed(nathaniel, karin, '1782-06-15', { loc: chapel })
  wed(obadiah, hannah, '1787', { note: 'First cousins.' })
  const henrik = P('Henrik', 'Lindqvist', { b: '1788', d: '1850', dad: lars, note: 'Mother not recorded.' })

  // Generation 4
  const elias = P('Elias', 'Ashgrove', { b: '1784-03-03', d: '1862-09-17', dad: nathaniel, mom: karin })
  const charity = P('Charity', 'Ashgrove', { b: '1786-08-21', d: '1871', dad: nathaniel, mom: karin })
  const gideon = P('Gideon', 'Ashgrove', { b: '1790', d: '1814-09-13', dad: nathaniel, mom: karin, note: 'Died at Fort McHenry. No children.' })
  E('Enlist', gideon, '1812')
  const jemima = P('Jemima', 'Ashgrove', { b: '1789-10-10', d: '1860', dad: obadiah, mom: hannah, note: 'Her parents were first cousins.' })
  const enoch = P('Enoch', 'Ashgrove', { b: '1792', d: '1870', dad: obadiah, mom: hannah, note: 'Never married. Raised a foundling as his son.' })
  const louisa = P('Louisa', 'Marchetti', { b: '1790', d: '1822-08-08', note: 'Died in the cholera summer.' })
  wed(elias, louisa, '1810-04-22', { loc: chapel })
  wed(elias, jemima, '1824', { note: 'Second marriage, to his first cousin.' })
  const tobias = P('Tobias', 'Achterberg', { b: '1780', d: '1855' })
  wed(charity, tobias, '1805-01-09', { loc: mill })

  // Generation 5
  const augustus = P('Augustus', 'Ashgrove', { b: '1812-12-01', d: '1890-05-05', dad: elias, mom: louisa })
  const cornelia = P('Cornelia', 'Ashgrove', { b: '1815', d: '1899', dad: elias, mom: louisa })
  const horatio = P('Horatio', 'Ashgrove', { b: '1826-02-28', d: '1901', dad: elias, mom: jemima, note: 'Half-brother of Augustus and Cornelia, and also their second cousin.' })
  const moses = P('Moses', 'Ashgrove', { b: '1830', d: '1904', dad: enoch, note: 'Left at the farm gate as an infant. Birth parents unknown; birth year estimated.' })
  adopt(moses, enoch, '1831', 'Adopted by a single father.')
  // A dozen Achterberg children, four of whom died young.
  const achterbergs = ([['Pieter', '1806', '1880'], ['Anneke', '1807', '1809'], ['Willem', '1809', '1863'], ['Margriet', '1810', '1894'],
    ['Dirk', '1812', '1812'], ['Cornelis', '1813', '1885'], ['Saskia', '1815', '1901'], ['Joost', '1817', '1821'], ['Hendrika', '1819', '1890'],
    ['Maarten', '1821', '1864'], ['Lotte', '1823', '1824'], ['Bastiaan', '1826', '1911']] as const)
    .map(([first, b, d]) => P(first, 'Achterberg', { b, d, dad: tobias, mom: charity }))
  E('Death', achterbergs[9], '1864-06-03', { note: 'Cold Harbor.' })
  const adelaide = P('Adelaide', 'Pennington-Smythe', { b: '1830', d: '1898', note: 'No children.' })
  wed(horatio, adelaide, '1851')
  const rufus = P('Rufus', 'Ashgrove', { b: '1836-06-06', d: '1899', mom: cornelia, note: 'Father never named. Took his mother’s surname.' })
  wed(achterbergs[6], henrik, '1836', { note: 'Saskia was 21, Henrik 48.' })
  P('Linnea', 'Lindqvist', { b: '1838', d: '1925', dad: henrik, mom: achterbergs[6] })

  // Generation 6
  const beatrix = P('Beatrix', 'Delacroix', { b: '1818', d: '1887' })
  const winifred = P('Winifred', 'Okafor', { b: '1825-03-15', d: '1902' })
  wed(augustus, beatrix, '1836', { div: '1845', note: 'One of the county’s first divorces.' })
  wed(augustus, winifred, '1847-09-09')
  const leopold = P('Leopold', 'Ashgrove', { b: '1838-01-31', d: '1910-10-10', dad: augustus, mom: beatrix })
  const clementine = P('Clementine', 'Ashgrove', { b: '1849', d: '1935', dad: augustus, mom: winifred })
  P('Bartholomew', 'Ashgrove', { nick: 'Bart', b: '1851', d: '1918-10-20', dad: augustus, mom: winifred, note: 'Died in the influenza pandemic.' })
  P('Octavia', 'Ashgrove', { b: '1855-02-02', d: '1855-02-02', dad: augustus, mom: winifred, note: 'Stillborn.' })
  const friedrich = P('Friedrich', 'Baumann', { b: '1810', d: '1871' })
  wed(beatrix, friedrich, '1846')
  P('Greta', 'Baumann', { b: '1848', d: '1920', dad: friedrich, mom: beatrix, note: 'Half-sister to Leopold through their mother.' })
  const moira = P('Moira', 'Gallagher', { b: '1840', d: '1866' })
  const moiraSister = P('Bridget', 'Gallagher', { b: '1844', d: '1930' })
  wed(rufus, moira, '1860')
  wed(rufus, moiraSister, '1868', { note: 'Married his late wife’s sister.' })
  P('Declan', 'Ashgrove', { b: '1862', d: '1940', dad: rufus, mom: moira })
  P('Fiona', 'Ashgrove', { b: '1870', d: '1955', dad: rufus, mom: moiraSister, note: 'Declan’s half-sister and also his cousin.' })

  // Generation 7
  const marguerite = P('Marguerite', 'Fontaine', { b: '1842', d: '1925' })
  wed(leopold, marguerite, '1862-06-21')
  const edmund = P('Edmund', 'Ashgrove', { b: '1864-04-04', d: '1941', dad: leopold, mom: marguerite })
  P('Florence', 'Ashgrove', { b: '1867', d: '1870', dad: leopold, mom: marguerite, note: 'Scarlet fever.' })
  const theodore = P('Theodore', 'Ashgrove', { nick: 'Teddy', b: '1870-08-08', d: '1916-07-01', dad: leopold, mom: marguerite, note: 'Killed on the first day of the Somme, serving with a Canadian regiment.' })
  const hiroshi = P('Hiroshi', 'Nakamura', { b: '1845', d: '1912' })
  wed(clementine, hiroshi, '1873')
  E('Move', hiroshi, '1869', { loc: harbor, note: 'Arrived from Yokohama.' })
  const kenji = P('Kenji', 'Nakamura', { b: '1875', d: '1950', dad: hiroshi, mom: clementine })
  P('Sakura', 'Nakamura', { nick: 'Sadie', b: '1878', d: '1969', dad: hiroshi, mom: clementine })
  const gustav = P('Gustav', 'Brandt', { b: '1840', d: '1905' })
  const mathilde = P('Mathilde', 'Brandt', { maiden: 'Vogel', b: '1846', d: '1931' })
  wed(gustav, mathilde, '1866')
  const ottilie = P('Ottilie', 'Brandt', { b: '1868', d: '1951', dad: gustav, mom: mathilde })
  const wilhelmina = P('Wilhelmina', 'Brandt', { nick: 'Minna', b: '1872', d: '1960', dad: gustav, mom: mathilde })

  // Generation 8: two brothers marry two sisters
  wed(edmund, ottilie, '1890-05-17')
  wed(theodore, wilhelmina, '1895', { note: 'Brother and sister of Edmund and Ottilie: their children are double cousins.' })
  const walter = P('Walter', 'Ashgrove', { b: '1892-09-01', d: '1970-03-03', dad: edmund, mom: ottilie, note: 'Married four times.' })
  const harriet = P('Harriet', 'Ashgrove', { b: '1894', d: '1987', dad: edmund, mom: ottilie })
  const arthur = P('Arthur', 'Ashgrove', { b: '1897', d: '1918-11-10', dad: edmund, mom: ottilie, note: 'Died the day before the Armistice.' })
  E('Enlist', arthur, '1917')
  P('Mabel', 'Ashgrove', { b: '1901-01-01', d: '2003-06-30', dad: edmund, mom: ottilie, note: 'Lived to 102.' })
  P('Ernest', 'Ashgrove', { b: '1896', d: '1975', dad: theodore, mom: wilhelmina })
  P('Theodora', 'Ashgrove', { b: '1917-02-14', d: '2005', dad: theodore, mom: wilhelmina, note: 'Born seven months after her father’s death.' })
  wed(wilhelmina, kenji, '1920', { note: 'Her late husband’s first cousin.' })
  P('Hana', 'Nakamura', { b: '1922', d: '2010', dad: kenji, mom: wilhelmina })

  // Generation 9
  const edith = P('Edith', 'Pym', { b: '1895', d: '1919-02-02', note: 'Influenza.' })
  const lillian = P('Lillian', 'Castellanos', { b: '1900', d: '1990' })
  const vera = P('Vera', 'Sokolova', { b: '1910', d: '1999' })
  const agnes = P('Agnes', 'Oyelaran', { b: '1905', d: '1988' })
  wed(walter, edith, '1915')
  wed(walter, lillian, '1921', { div: '1935' })
  wed(walter, vera, '1936', { div: '1958' })
  wed(walter, agnes, '1962')
  P('Robert', 'Ashgrove', { nick: 'Bobby', b: '1916', d: '1944-06-06', dad: walter, mom: edith, note: 'Killed in Normandy.' })
  const dorothy = P('Dorothy', 'Ashgrove', { nick: 'Dot', b: '1923-03-08', d: '2015', dad: walter, mom: lillian })
  P('Peter', 'Ashgrove', { b: '1938-12-24', d: '2020', dad: walter, mom: vera, note: 'Twin of Paul.' })
  P('Paul', 'Ashgrove', { b: '1938-12-24', d: '1938-12-26', dad: walter, mom: vera, note: 'Twin of Peter. Lived two days.' })
  const margaret = P('Margaret', 'Ashgrove', { nick: 'Peggy', b: '1941', dad: walter, mom: vera })
  const jo = P('Josephine', 'Hartley', { nick: 'Jo', b: '1896', d: '1980' })
  wed(harriet, jo, '1926', { note: 'Lifelong partners; never legally married. Recorded as a marriage so they appear together.' })
  const daniel = P('Daniel', 'Hartley-Ashgrove', { b: '1928', d: '2011', dad: jo, mom: harriet, note: 'Adopted in 1930. Two mothers: Josephine is recorded in the father field because a person has only those two.' })
  adopt(daniel, harriet, '1930')
  adopt(daniel, jo, '1930')

  // Generation 10
  const samuel = P('Samuel', 'Okonkwo', { b: '1920', d: '1998' })
  P('Walter', 'Ashgrove', { b: '1963', dad: walter, mom: agnes, note: 'Named for his father, who was 71 when he was born.' })
  wed(dorothy, samuel, '1946-06-01', { loc: city })
  const grace = P('Grace', 'Okonkwo', { b: '1948-10-10', dad: samuel, mom: dorothy })
  P('Michael', 'Okonkwo', { b: '1951', d: '2019', dad: samuel, mom: dorothy, note: 'Parkinson’s disease.' })
  P('Ruth', 'Okonkwo', { b: '1955', dad: samuel, mom: dorothy })
  const giancarlo = P('Giancarlo', 'Marchetti', { b: '1937', d: '2001' })
  const david = P('David', 'Levi', { b: '1938', d: '2020' })
  wed(margaret, giancarlo, '1965', { div: '1972' })
  wed(margaret, david, '1975')
  const anna = P('Anna', 'Marchetti', { b: '1967', dad: giancarlo, mom: margaret })
  const naomi = P('Naomi', 'Levi', { b: '1940', d: '1970', note: 'David’s first wife.' })
  wed(david, naomi, '1962')
  P('Noah', 'Levi', { b: '1964', dad: david, mom: naomi, note: 'Margaret’s stepson.' })
  P('Miriam', 'Levi', { b: '1966', dad: david, mom: naomi, note: 'Margaret’s stepdaughter.' })
  P('Jonah', 'Levi', { b: '1977', dad: david, mom: margaret })
  const rosa = P('Rosa', 'Jiménez', { b: '1932', d: '2018' })
  wed(daniel, rosa, '1955', { loc: coast })
  P('Elena', 'Hartley-Ashgrove', { b: '1957', dad: daniel, mom: rosa })
  P('Tomás', 'Hartley-Ashgrove', { b: '1960-05-05', d: '1960-09-01', dad: daniel, mom: rosa, note: 'Congenital heart defect.' })
  const luis = P('Luis', 'Hartley-Ashgrove', { b: '1962', dad: daniel, mom: rosa })

  // Generation 11
  const peterL = P('Peter', 'Lindqvist', { b: '1945', note: 'No known link to the eighteenth-century Lindqvists.' })
  wed(grace, peterL, '1972')
  const amara = P('Amara', 'Lindqvist', { b: '1975-07-19', dad: peterL, mom: grace })
  const kofi = P('Kofi', 'Lindqvist', { b: '1978', dad: peterL, mom: grace })
  const signe = P('Signe', 'Lindqvist', { b: '1981', d: '2009-11-11', dad: peterL, mom: grace, note: 'Breast cancer, aged 28.' })
  wed(anna, luis, '1992', { note: 'Related only on paper: Luis’s father was adopted into the family.' })
  P('Catalina Margarita Esperanza', 'Hartley-Ashgrove-Marchetti', { nick: 'Cat', b: '1995', dad: luis, mom: anna, note: 'The longest name in the family.' })
  P('', '', { nick: 'Bo', b: '1998', dad: luis, mom: anna, note: 'Goes only by a nickname.' })

  // Generation 12
  const mateo = P('Mateo', 'Reyes', { b: '1973' })
  const priya = P('Priya', 'Nair', { b: '1980' })
  wed(amara, mateo, '2003', { div: '2015' })
  wed(amara, priya, '2018')
  const sofia = P('Sofia', 'Reyes', { b: '2005-02-02', dad: mateo, mom: amara })
  P('Lucas', 'Reyes', { b: '2008', dad: mateo, mom: amara })
  const arjun = P('Arjun', 'Nair-Lindqvist', { b: '2019', dad: priya, mom: amara, note: 'Adopted in 2020. Two mothers.' })
  adopt(arjun, amara, '2020')
  adopt(arjun, priya, '2020')
  P('Zuri', 'Lindqvist', { b: '2012', dad: kofi, note: 'Born by surrogacy; single father.' })
  const ben = P('Ben', 'Carter', { b: '1979' })
  const chloe = P('Chloe', 'Adeyemi', { b: '1985' })
  wed(signe, ben, '2005')
  wed(ben, chloe, '2012')
  P('Olive', 'Carter', { b: '2007', dad: ben, mom: signe })
  P('Finn', 'Carter', { b: '2014', dad: ben, mom: chloe, note: 'Olive’s half-brother.' })

  // Generation 13
  const jaden = P('Jaden', 'Wu', { b: '2004' })
  P('', 'Reyes-Wu', { b: '2025-08-30', dad: jaden, mom: sofia, note: 'Not named yet. Parents are not married.' })

  // In the records but connected to no one.
  P('Unplaced', 'Ashgrove', { b: '1800', note: 'Appears in a parish register. Nobody knows where they fit.' })

  addStories(persons, events)
  addNews({ persons, events })
  return { persons, events, locations, versions: { persons: 1, events: 1, locations: 1 } }
}

/** The tree opens on the person whose name matches the account. */
export const demoAccount = { id: 0, name: 'Amara Lindqvist', email: 'test-family@gene.invalid', role: 'Owner' as const, owner: null }
