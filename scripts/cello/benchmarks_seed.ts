/**
 * The cello benchmarks as first proposed (docs/cello-plan.md, phase 1): about 160 standard works spread over forms, eras
 * and levels, which every later grader calibrates against. This file is only the seed: the proposed levels are the
 * session's own estimate, to be set against the syllabus levels, graded again blind by two graders, fact-checked by
 * three agents, and read through by a cellist (decision 11). The settled record is data/cello/benchmarks/benchmarks.json.
 *
 * Row: composer | title | type | settings | scoring | year | minutes | proposed level | notes | arranger
 * Scoring: vc = cello alone · pf piano · orch orchestra (piano reduction as the alternative) · orch/pf either ·
 *          str string orchestra · bc continuo · 2vc · vn+vc · va+vc · vc+db · vn+vc+orch · vn+vc+pf+orch
 *
 *   npx tsx scripts/cello/benchmarks_seed.ts     → data/cello/benchmarks/proposed.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROWS = `
# unaccompanied
Bach, Johann Sebastian | Suite No. 1 for Solo Cello in G major, BWV 1007 | solo | solo | vc | c. 1720 | 18 | 5 | The best-known suite; open-string resonance |
Bach, Johann Sebastian | Suite No. 2 for Solo Cello in D minor, BWV 1008 | solo | solo | vc | c. 1720 | 20 | 5 | |
Bach, Johann Sebastian | Suite No. 3 for Solo Cello in C major, BWV 1009 | solo | solo | vc | c. 1720 | 22 | 6 | |
Bach, Johann Sebastian | Suite No. 4 for Solo Cello in E-flat major, BWV 1010 | solo | solo | vc | c. 1720 | 24 | 7 | Awkward key; wide extensions in the Prelude |
Bach, Johann Sebastian | Suite No. 5 for Solo Cello in C minor, BWV 1011 | solo | solo | vc | c. 1720 | 25 | 7 | Written with the A string tuned down to G |
Bach, Johann Sebastian | Suite No. 6 for Solo Cello in D major, BWV 1012 | solo | solo | vc | c. 1720 | 30 | 9 | For a five-string instrument; very high on four strings |
Kodály, Zoltán | Sonata for Solo Cello, Op. 8 | solo | solo | vc | 1915 | 30 | 10 | Lower strings retuned to B and F-sharp |
Britten, Benjamin | Suite No. 1 for Solo Cello, Op. 72 | solo | solo | vc | 1964 | 25 | 9 | |
Britten, Benjamin | Suite No. 3 for Solo Cello, Op. 87 | solo | solo | vc | 1971 | 22 | 9 | |
Cassadó, Gaspar | Suite for Solo Cello | solo | solo | vc | 1926 | 16 | 8 | |
Hindemith, Paul | Sonata for Solo Cello, Op. 25 No. 3 | solo | solo | vc | 1922 | 10 | 8 | |
Reger, Max | Suite No. 1 for Solo Cello in G major, Op. 131c No. 1 | solo | solo | vc | 1915 | 12 | 7 | |
Ligeti, György | Sonata for Solo Cello | solo | solo | vc | 1948–53 | 9 | 8 | |
Crumb, George | Sonata for Solo Cello | solo | solo | vc | 1955 | 11 | 7 | |
Dutilleux, Henri | Trois strophes sur le nom de Sacher | solo | solo | vc | 1976–82 | 10 | 9 | Lower strings retuned |
Ysaÿe, Eugène | Sonata for Solo Cello in C minor, Op. 28 | solo | solo | vc | 1923 | 13 | 8 | |
Gabrielli, Domenico | Ricercar No. 1 in G minor | solo | solo | vc | 1689 | 2 | 3 | Among the earliest music for cello alone |
Dall'Abaco, Joseph | Capriccio No. 1 in C minor | solo | solo | vc | c. 1770 | 4 | 5 | |
Penderecki, Krzysztof | Per Slava | solo | solo | vc | 1986 | 6 | 8 | |
Sollima, Giovanni | Lamentatio | solo | solo | vc | 1998 | 6 | 8 | The cellist also sings |
Tcherepnin, Alexander | Suite for Solo Cello, Op. 76 | solo | solo | vc | 1946 | 7 | 6 | |
Bloch, Ernest | Suite No. 1 for Solo Cello | solo | solo | vc | 1956 | 10 | 6 | |
Saariaho, Kaija | Sept papillons | solo | solo | vc | 2000 | 11 | 9 | Harmonics and bow-pressure colours throughout |
Xenakis, Iannis | Kottos | solo | solo | vc | 1977 | 9 | 10 | |
Summer, Mark | Julie-O | solo | solo | vc | 1988 | 4 | 6 | Pizzicato and percussive techniques |
Tsintsadze, Sulkhan | Chonguri | solo | solo | vc | 1978 | 2 | 5 | Pizzicato throughout |

# sonatas and duos with piano or continuo
Beethoven, Ludwig van | Sonata No. 1 in F major, Op. 5 No. 1 | sonata | piano | pf | 1796 | 24 | 7 | |
Beethoven, Ludwig van | Sonata No. 2 in G minor, Op. 5 No. 2 | sonata | piano | pf | 1796 | 25 | 7 | |
Beethoven, Ludwig van | Sonata No. 3 in A major, Op. 69 | sonata | piano | pf | 1808 | 26 | 8 | |
Beethoven, Ludwig van | Sonata No. 4 in C major, Op. 102 No. 1 | sonata | piano | pf | 1815 | 15 | 7 | |
Beethoven, Ludwig van | Sonata No. 5 in D major, Op. 102 No. 2 | sonata | piano | pf | 1815 | 20 | 8 | Ends with a fugue |
Brahms, Johannes | Sonata No. 1 in E minor, Op. 38 | sonata | piano | pf | 1862–65 | 26 | 7 | |
Brahms, Johannes | Sonata No. 2 in F major, Op. 99 | sonata | piano | pf | 1886 | 28 | 8 | |
Mendelssohn, Felix | Sonata No. 1 in B-flat major, Op. 45 | sonata | piano | pf | 1838 | 25 | 7 | |
Mendelssohn, Felix | Sonata No. 2 in D major, Op. 58 | sonata | piano | pf | 1843 | 26 | 8 | |
Chopin, Frédéric | Sonata in G minor, Op. 65 | sonata | piano | pf | 1846 | 28 | 8 | |
Schubert, Franz | Sonata in A minor, D. 821 ("Arpeggione") | sonata | piano | pf | 1824 | 24 | 8 | Written for the arpeggione; lies high on the cello |
Schumann, Robert | Fantasiestücke, Op. 73 | suite | piano | pf | 1849 | 11 | 7 | Written for clarinet, with cello or violin as the composer's alternatives |
Schumann, Robert | Adagio and Allegro in A-flat major, Op. 70 | short | piano | pf | 1849 | 9 | 7 | Written for horn, with cello or violin as the composer's alternatives |
Schumann, Robert | Fünf Stücke im Volkston, Op. 102 | suite | piano | pf | 1849 | 16 | 6 | |
Grieg, Edvard | Sonata in A minor, Op. 36 | sonata | piano | pf | 1883 | 27 | 7 | |
Rachmaninoff, Sergei | Sonata in G minor, Op. 19 | sonata | piano | pf | 1901 | 35 | 8 | The piano part is the harder |
Franck, César | Sonata in A major, FWV 8 (arr. for cello) | sonata | piano | pf | 1886 | 28 | 8 | The violin sonata in the cello version Franck approved | Jules Delsart
Fauré, Gabriel | Sonata No. 1 in D minor, Op. 109 | sonata | piano | pf | 1917 | 19 | 8 | |
Fauré, Gabriel | Sonata No. 2 in G minor, Op. 117 | sonata | piano | pf | 1921 | 18 | 8 | |
Debussy, Claude | Sonata in D minor, L. 135 | sonata | piano | pf | 1915 | 11 | 8 | |
Saint-Saëns, Camille | Sonata No. 1 in C minor, Op. 32 | sonata | piano | pf | 1872 | 21 | 7 | |
Strauss, Richard | Sonata in F major, Op. 6 | sonata | piano | pf | 1883 | 26 | 8 | |
Shostakovich, Dmitri | Sonata in D minor, Op. 40 | sonata | piano | pf | 1934 | 27 | 8 | |
Prokofiev, Sergei | Sonata in C major, Op. 119 | sonata | piano | pf | 1949 | 24 | 7 | |
Britten, Benjamin | Sonata in C major, Op. 65 | sonata | piano | pf | 1961 | 20 | 9 | |
Barber, Samuel | Sonata, Op. 6 | sonata | piano | pf | 1932 | 18 | 8 | |
Kodály, Zoltán | Sonata, Op. 4 | sonata | piano | pf | 1910 | 18 | 7 | |
Martinů, Bohuslav | Sonata No. 2, H. 286 | sonata | piano | pf | 1941 | 19 | 8 | |
Poulenc, Francis | Sonata, FP 143 | sonata | piano | pf | 1948 | 22 | 8 | |
Carter, Elliott | Sonata | sonata | piano | pf | 1948 | 20 | 9 | Metric modulation between the two players |
Schnittke, Alfred | Sonata No. 1 | sonata | piano | pf | 1978 | 20 | 8 | |
Bridge, Frank | Sonata in D minor, H. 125 | sonata | piano | pf | 1913–17 | 23 | 8 | |
Boëllmann, Léon | Sonata in A minor, Op. 40 | sonata | piano | pf | 1897 | 22 | 7 | |
Hindemith, Paul | Sonata, Op. 11 No. 3 | sonata | piano | pf | 1919 | 22 | 8 | |
Vivaldi, Antonio | Sonata in E minor, RV 40 | sonata | continuo | bc | c. 1740 | 11 | 3 | |
Vivaldi, Antonio | Sonata in B-flat major, RV 46 | sonata | continuo | bc | c. 1740 | 10 | 4 | |
Marcello, Benedetto | Sonata in F major, Op. 1 No. 1 | sonata | continuo | bc | c. 1732 | 7 | 2 | |
Marcello, Benedetto | Sonata in E minor, Op. 1 No. 2 | sonata | continuo | bc | c. 1732 | 7 | 2 | |
Sammartini, Giovanni Battista | Sonata in G major | sonata | continuo | bc | c. 1742 | 10 | 6 | Attribution doubtful; thumb position and double stops |
Boccherini, Luigi | Sonata in A major, G. 4 | sonata | continuo | bc | c. 1770 | 10 | 7 | |
Bréval, Jean-Baptiste | Sonata in C major, Op. 40 No. 1 | sonata | piano | pf | 1795 | 8 | 2 | The standard first sonata |
Eccles, Henry | Sonata in G minor (arr. for cello) | sonata | piano | pf | 1720 | 8 | 4 | From a violin sonata |
Romberg, Bernhard | Sonata in E minor, Op. 38 No. 1 | sonata | piano | pf | c. 1826 | 12 | 3 | Teaching sonata |
Francoeur, François | Sonata in E major (arr. for cello) | sonata | piano | pf | c. 1730 | 9 | 5 | From a violin sonata | Arnold Trowell
Locatelli, Pietro | Sonata in D major (arr. for cello) | sonata | piano | pf | c. 1740 | 13 | 8 | From a violin sonata; high passagework | Alfredo Piatti
Haydn, Joseph | Divertimento in D major (arr. for cello) | suite | piano | pf | c. 1770 | 9 | 5 | From a baryton trio | Gregor Piatigorsky
Couperin, François | Pièces en concert | suite | piano | pf | 1724 | 12 | 5 | Five pieces from Les goûts-réunis | Paul Bazelaire
Stravinsky, Igor | Suite italienne (version for cello and piano) | suite | piano | pf | 1932 | 18 | 8 | From Pulcinella, made with Piatigorsky |
Falla, Manuel de | Suite populaire espagnole | suite | piano | pf | 1914 | 13 | 7 | From the Seven Spanish Folksongs | Maurice Maréchal
Mendelssohn, Felix | Variations concertantes, Op. 17 | short | piano | pf | 1829 | 9 | 7 | |
Beethoven, Ludwig van | Seven Variations on "Bei Männern, welche Liebe fühlen", WoO 46 | short | piano | pf | 1801 | 10 | 6 | |
Beethoven, Ludwig van | Twelve Variations on "See the conqu'ring hero comes", WoO 45 | short | piano | pf | 1796 | 12 | 6 | |
Chopin, Frédéric | Introduction and Polonaise brillante in C major, Op. 3 | showpiece | piano | pf | 1829 | 9 | 8 | Usually played in Feuermann's or Gendron's virtuoso version |
Martinů, Bohuslav | Variations on a Theme of Rossini, H. 290 | showpiece | piano | pf | 1942 | 8 | 8 | |
Piazzolla, Astor | Le Grand Tango | showpiece | piano | pf | 1982 | 11 | 8 | |
Ginastera, Alberto | Pampeana No. 2, Op. 21 | showpiece | piano | pf | 1950 | 9 | 8 | |
Webern, Anton | Three Little Pieces, Op. 11 | short | piano | pf | 1914 | 2 | 7 | |
Pärt, Arvo | Spiegel im Spiegel (version for cello and piano) | short | piano | pf | 1978 | 9 | 2 | Slow sustained lines; bow control and intonation |
Pärt, Arvo | Fratres (version for cello and piano) | short | piano | pf | 1989 | 11 | 8 | |

# concertos and concert pieces
Haydn, Joseph | Concerto No. 1 in C major, Hob. VIIb:1 | concerto | orchestra | orch | c. 1765 | 25 | 7 | |
Haydn, Joseph | Concerto No. 2 in D major, Hob. VIIb:2 | concerto | orchestra | orch | 1783 | 25 | 9 | Very high and exposed |
Boccherini, Luigi | Concerto in B-flat major, G. 482 (arr. Grützmacher) | concerto | orchestra | orch | 1895 | 21 | 7 | Grützmacher's Romantic compilation from several Boccherini works | Friedrich Grützmacher
Boccherini, Luigi | Concerto in G major, G. 480 | concerto | orchestra | orch | c. 1770 | 18 | 7 | |
Vivaldi, Antonio | Concerto in C minor, RV 401 | concerto | orchestra | str | c. 1725 | 11 | 5 | |
Vivaldi, Antonio | Concerto for Two Cellos in G minor, RV 531 | duet | orchestra | 2vc+str | c. 1720 | 10 | 5 | |
Bach, Carl Philipp Emanuel | Concerto in A major, Wq. 172 | concerto | orchestra | str | 1753 | 20 | 7 | |
Schumann, Robert | Concerto in A minor, Op. 129 | concerto | orchestra | orch | 1850 | 25 | 8 | |
Saint-Saëns, Camille | Concerto No. 1 in A minor, Op. 33 | concerto | orchestra | orch | 1872 | 19 | 7 | |
Lalo, Édouard | Concerto in D minor | concerto | orchestra | orch | 1876 | 26 | 7 | |
Dvořák, Antonín | Concerto in B minor, Op. 104, B. 191 | concerto | orchestra | orch | 1894–95 | 40 | 9 | |
Tchaikovsky, Pyotr Ilyich | Variations on a Rococo Theme, Op. 33 | concertpiece | orchestra | orch | 1877 | 18 | 9 | Usually played in Fitzenhagen's version |
Elgar, Edward | Concerto in E minor, Op. 85 | concerto | orchestra | orch | 1919 | 28 | 8 | |
Brahms, Johannes | Double Concerto in A minor, Op. 102 | duet | orchestra | vn+vc+orch | 1887 | 33 | 9 | |
Beethoven, Ludwig van | Triple Concerto in C major, Op. 56 | duet | orchestra | vn+vc+pf+orch | 1804 | 35 | 9 | The cello has the hardest of the three solo parts |
Shostakovich, Dmitri | Concerto No. 1 in E-flat major, Op. 107 | concerto | orchestra | orch | 1959 | 28 | 9 | |
Shostakovich, Dmitri | Concerto No. 2, Op. 126 | concerto | orchestra | orch | 1966 | 33 | 9 | |
Prokofiev, Sergei | Sinfonia concertante in E minor, Op. 125 | concerto | orchestra | orch | 1952 | 38 | 10 | |
Barber, Samuel | Concerto, Op. 22 | concerto | orchestra | orch | 1945 | 27 | 10 | |
Walton, William | Concerto | concerto | orchestra | orch | 1956 | 29 | 9 | |
Britten, Benjamin | Symphony for Cello and Orchestra, Op. 68 | concerto | orchestra | orch | 1963 | 34 | 10 | |
Dutilleux, Henri | Tout un monde lointain… | concerto | orchestra | orch | 1970 | 27 | 10 | |
Lutosławski, Witold | Concerto | concerto | orchestra | orch | 1970 | 24 | 10 | |
Kabalevsky, Dmitri | Concerto No. 1 in G minor, Op. 49 | concerto | orchestra | orch | 1949 | 18 | 6 | Written for young players |
Khachaturian, Aram | Concerto in E minor | concerto | orchestra | orch | 1946 | 33 | 8 | |
Bloch, Ernest | Schelomo | concertpiece | orchestra | orch | 1916 | 22 | 8 | Hebraic Rhapsody |
Bruch, Max | Kol Nidrei, Op. 47 | concertpiece | orchestra,piano | orch/pf | 1880 | 11 | 6 | |
Fauré, Gabriel | Élégie, Op. 24 | concertpiece | piano,orchestra | pf/orch | 1880 | 7 | 5 | |
Saint-Saëns, Camille | Allegro appassionato, Op. 43 | concertpiece | piano,orchestra | pf/orch | 1873 | 4 | 5 | |
Dvořák, Antonín | Silent Woods, Op. 68 No. 5, B. 182 | concertpiece | piano,orchestra | pf/orch | 1891 | 6 | 5 | |
Dvořák, Antonín | Rondo in G minor, Op. 94, B. 181 | concertpiece | piano,orchestra | pf/orch | 1891 | 8 | 7 | |
Tchaikovsky, Pyotr Ilyich | Pezzo capriccioso, Op. 62 | showpiece | orchestra,piano | orch/pf | 1887 | 7 | 8 | |
Tchaikovsky, Pyotr Ilyich | Nocturne in D minor, Op. 19 No. 4 (version for cello) | short | orchestra,piano | orch/pf | 1888 | 4 | 4 | The composer's own arrangement of the piano piece |
Glazunov, Alexander | Chant du ménestrel, Op. 71 | concertpiece | orchestra,piano | orch/pf | 1900 | 4 | 5 | |
Respighi, Ottorino | Adagio con variazioni | concertpiece | orchestra,piano | orch/pf | 1921 | 11 | 7 | |
Goltermann, Georg | Concerto No. 4 in G major, Op. 65 | concerto | orchestra | orch | 1872 | 13 | 4 | The standard student concerto |
Goltermann, Georg | Concerto No. 1 in A minor, Op. 14 | concerto | orchestra | orch | 1852 | 22 | 6 | |
Klengel, Julius | Concertino No. 1 in C major, Op. 7 | concerto | piano | pf | 1885 | 12 | 3 | Student concertino |
Bach, Johann Christian | Concerto in C minor (arr. Casadesus) | concerto | orchestra | orch | 1947 | 15 | 5 | Written by Henri Casadesus in J. C. Bach's name |
Davydov, Karl | Concerto No. 2 in A minor, Op. 14 | concerto | orchestra | orch | 1863 | 22 | 8 | |
Herbert, Victor | Concerto No. 2 in E minor, Op. 30 | concerto | orchestra | orch | 1894 | 23 | 8 | |
Gulda, Friedrich | Concerto for Cello and Wind Orchestra | concerto | orchestra | orch | 1980 | 30 | 8 | With wind band, guitar, bass and drums |
Monn, Georg Matthias | Concerto in G minor | concerto | orchestra | str | c. 1745 | 20 | 6 | |
Stamitz, Carl | Concerto No. 2 in A major | concerto | orchestra | orch | c. 1780 | 18 | 6 | |
Tartini, Giuseppe | Concerto in A major | concerto | orchestra | str | c. 1740 | 14 | 6 | Written for viola da gamba or cello |

# short pieces and showpieces
Saint-Saëns, Camille | The Swan, from The Carnival of the Animals | short | piano | pf | 1886 | 3 | 4 | Sustained tone and shifting in the upper register |
Fauré, Gabriel | Après un rêve, Op. 7 No. 1 (arr. for cello) | short | piano | pf | 1877 | 3 | 4 | From the song | Pablo Casals
Fauré, Gabriel | Sicilienne, Op. 78 | short | piano | pf | 1898 | 4 | 4 | |
Fauré, Gabriel | Papillon, Op. 77 | showpiece | piano | pf | 1884 | 3 | 6 | |
Popper, David | Elfentanz, Op. 39 | showpiece | piano,orchestra | pf/orch | 1881 | 3 | 8 | Fast spiccato in thumb position throughout |
Popper, David | Tarantella, Op. 33 | showpiece | piano,orchestra | pf/orch | 1880 | 5 | 7 | |
Popper, David | Hungarian Rhapsody, Op. 68 | showpiece | piano,orchestra | pf/orch | 1894 | 8 | 8 | |
Popper, David | Gavotte No. 2 in D major, Op. 23 | short | piano | pf | 1879 | 4 | 5 | |
Popper, David | Spinning Song, Op. 55 No. 1 | showpiece | piano | pf | 1887 | 3 | 8 | |
Squire, William Henry | Tarantella, Op. 23 | short | piano | pf | 1896 | 3 | 3 | |
Squire, William Henry | Danse rustique, Op. 20 No. 5 | short | piano | pf | 1895 | 3 | 2 | |
Squire, William Henry | Bourrée, Op. 24 | short | piano | pf | 1897 | 3 | 2 | |
Davydov, Karl | At the Fountain, Op. 20 No. 2 | showpiece | piano | pf | 1873 | 4 | 8 | |
Rachmaninoff, Sergei | Vocalise, Op. 34 No. 14 (arr. for cello) | short | piano | pf | 1915 | 6 | 5 | From the wordless song | Leonard Rose
Glazunov, Alexander | Sérénade espagnole, Op. 20 No. 2 | short | piano,orchestra | pf/orch | 1888 | 3 | 5 | |
Granados, Enrique | Intermezzo from Goyescas (arr. for cello) | short | piano | pf | 1916 | 5 | 6 | From the opera | Gaspar Cassadó
Cassadó, Gaspar | Requiebros | showpiece | piano | pf | 1934 | 5 | 7 | |
Paganini, Niccolò | Variations on One String on a Theme from Rossini's "Moses" (arr. for cello) | showpiece | piano | pf | 1819 | 8 | 9 | Played on the A string alone | Pierre Fournier
Rossini, Gioachino | Une larme | short | piano | pf | 1858 | 9 | 6 | Theme and variations |
Bloch, Ernest | Prayer, from From Jewish Life | short | piano | pf | 1924 | 4 | 4 | |
Goens, Daniel van | Scherzo, Op. 12 | showpiece | piano | pf | c. 1890 | 3 | 6 | |
Senaillé, Jean-Baptiste | Allegro spiritoso (arr. for cello) | short | piano | pf | c. 1720 | 3 | 5 | From a violin sonata | Joseph Salmon
Frescobaldi, Girolamo | Toccata (arr. Cassadó) | short | piano | pf | 1925 | 5 | 6 | Written by Cassadó in Frescobaldi's name |
Bach, Johann Sebastian | Arioso, from Cantata BWV 156 (arr. for cello) | short | piano | pf | 1729 | 3 | 2 | |
Marie, Gabriel | La cinquantaine | short | piano | pf | 1887 | 3 | 2 | |
Bridge, Frank | Scherzo, H. 19a | short | piano | pf | 1902 | 3 | 5 | |
Elgar, Edward | Salut d'amour, Op. 12 (version for cello) | short | piano | pf | 1888 | 3 | 3 | |
Nölck, August | Herbstblume, Op. 116 No. 6 | short | piano | pf | c. 1910 | 2 | 1 | Easy piece in the lower positions | | Ten Original Pieces, Op. 116
Trowell, Arnold | Arioso, Op. 4 No. 7 | short | piano | pf | 1908 | 3 | 2 | | | Twelve Morceaux faciles, Op. 4
Goltermann, Georg | Étude-Caprice, Op. 54 No. 4 | showpiece | piano | pf | c. 1870 | 3 | 5 | |
Tchaikovsky, Pyotr Ilyich | Chanson triste, Op. 40 No. 2 (arr. for cello) | short | piano | pf | 1878 | 3 | 2 | From the piano piece |
Schumann, Robert | Träumerei, Op. 15 No. 7 (arr. for cello) | short | piano | pf | 1838 | 3 | 2 | From Kinderszenen |

# duos and ensembles of cellos
Kodály, Zoltán | Duo for Violin and Cello, Op. 7 | duet | other | vn+vc | 1914 | 25 | 9 | |
Ravel, Maurice | Sonata for Violin and Cello in A minor, M. 73 | duet | other | vn+vc | 1920–22 | 20 | 9 | |
Handel, George Frideric | Passacaglia (arr. Halvorsen, version for violin and cello) | duet | other | vn+vc | 1894 | 7 | 8 | After the harpsichord Suite HWV 432 | Johan Halvorsen
Glière, Reinhold | 8 Pieces for Violin and Cello, Op. 39 | duet | other | vn+vc | 1909 | 18 | 4 | |
Beethoven, Ludwig van | Duet for Viola and Cello in E-flat major, WoO 32 ("Eyeglasses") | duet | other | va+vc | 1796 | 9 | 6 | |
Rossini, Gioachino | Duetto for Cello and Double Bass in D major | duet | other | vc+db | 1824 | 15 | 7 | |
Barrière, Jean-Baptiste | Sonata for Two Cellos in G major | duet | duo | 2vc | c. 1740 | 10 | 7 | Book 4 No. 4 |
Offenbach, Jacques | Duo for Two Cellos in C major, Op. 49 No. 1 | duet | duo | 2vc | 1847 | 6 | 1 | First of the progressive duets |
Offenbach, Jacques | Duo for Two Cellos in A minor, Op. 53 No. 2 | duet | duo | 2vc | 1847 | 14 | 6 | |
Popper, David | Suite for Two Cellos, Op. 16 | duet | duo | 2vc | 1876 | 15 | 7 | |
Boccherini, Luigi | Sonata for Two Cellos in C major, G. 74 | duet | duo | 2vc | c. 1770 | 12 | 7 | |
Kummer, Friedrich August | Duet for Two Cellos in C major, Op. 22 No. 1 | duet | duo | 2vc | c. 1830 | 9 | 3 | |
Glière, Reinhold | Ten Duets for Two Cellos, Op. 53 | duet | duo | 2vc | 1911 | 20 | 5 | |
Martinů, Bohuslav | Duo No. 1 for Violin and Cello, H. 157 (Preludium – Rondo) | duet | other | vn+vc | 1927 | 12 | 7 | |

# studies
Popper, David | Étude No. 1 in C major | etude | solo | vc | 1901 | 2 | 6 | Bow distribution across the strings | | Hohe Schule des Violoncello-Spiels, Op. 73
Popper, David | Étude No. 9 in E-flat major | etude | solo | vc | 1901 | 3 | 8 | Double stops in thirds, sixths and octaves | | Hohe Schule des Violoncello-Spiels, Op. 73
Popper, David | Étude No. 22 in G major | etude | solo | vc | 1901 | 3 | 7 | Thumb-position passagework | | Hohe Schule des Violoncello-Spiels, Op. 73
Popper, David | Étude No. 38 in D major | etude | solo | vc | 1902 | 3 | 8 | Staccato and thumb position | | Hohe Schule des Violoncello-Spiels, Op. 73
Popper, David | Ten Medium-Difficult Studies, Op. 76 | etude | solo | vc | 1907 | 25 | 5 | Preparation for the High School |
Popper, David | Fifteen Easy Studies, Op. 76a | etude | solo,duo | vc | 1908 | 25 | 2 | In the first position, with an optional second cello |
Duport, Jean-Louis | Étude No. 7 in G minor | etude | solo | vc | 1806 | 3 | 6 | String crossings | | 21 Études
Duport, Jean-Louis | Étude No. 8 in D major | etude | solo | vc | 1806 | 4 | 7 | Double stops | | 21 Études
Piatti, Alfredo | Caprice No. 1 in G minor | etude | solo | vc | 1865 | 3 | 8 | Self-accompanying string crossings | | 12 Caprices, Op. 25
Piatti, Alfredo | Caprice No. 12 in E minor | etude | solo | vc | 1865 | 5 | 9 | | | 12 Caprices, Op. 25
Dotzauer, Friedrich | 113 Studies, Book 1 (Nos. 1–34) | etude | solo | vc | c. 1900 | | 2 | The standard first study book, in Klingenberg's selection | | 113 Studies
Dotzauer, Friedrich | 113 Studies, Book 2 (Nos. 35–62) | etude | solo | vc | c. 1900 | | 4 | | | 113 Studies
Dotzauer, Friedrich | 113 Studies, Book 4 (Nos. 86–113) | etude | solo | vc | c. 1900 | | 7 | | | 113 Studies
Lee, Sebastian | 40 Melodic and Progressive Studies, Op. 31, Book 1 (Nos. 1–22) | etude | solo | vc | 1842 | | 3 | | | 40 Melodic and Progressive Studies, Op. 31
Lee, Sebastian | 40 Melodic and Progressive Studies, Op. 31, Book 2 (Nos. 23–40) | etude | solo | vc | 1842 | | 5 | | | 40 Melodic and Progressive Studies, Op. 31
Franchomme, Auguste | 12 Caprices, Op. 7 | etude | solo,duo | vc | 1835 | 35 | 7 | With an optional second cello |
Grützmacher, Friedrich | Technology of Cello Playing, Op. 38, Book 1 (Nos. 1–12) | etude | solo | vc | 1854 | | 6 | | | Technology of Cello Playing, Op. 38
Grützmacher, Friedrich | Technology of Cello Playing, Op. 38, Book 2 (Nos. 13–24) | etude | solo | vc | 1854 | | 9 | | | Technology of Cello Playing, Op. 38
Servais, Adrien-François | Six Caprices, Op. 11 | etude | solo,duo | vc | 1854 | 22 | 8 | With an optional second cello |
Schroeder, Alwin | 170 Foundation Studies, Volume 1 | etude | solo | vc | 1916 | | 3 | An anthology from Dotzauer, Lee, Franchomme and others |
Kummer, Friedrich August | Ten Melodic Studies, Op. 57 | etude | solo,duo | vc | c. 1840 | 20 | 3 | With an optional second cello |
Merk, Joseph | 20 Studies, Op. 11 | etude | solo | vc | c. 1830 | | 6 | |
Cossmann, Bernhard | Studies for Developing Agility | technique | solo | vc | 1876 | | 6 | Trill and finger-strength exercises |
Feuillard, Louis R. | Daily Exercises | technique | solo | vc | 1919 | | 5 | Left-hand and bowing exercises across all positions |
Ševčík, Otakar | 40 Variations, Op. 3 (arr. for cello) | technique | solo | vc | 1893 | | 5 | Bowing variations | Louis R. Feuillard
Klengel, Julius | Technical Studies, Volume 1 | technique | solo | vc | 1909 | | 5 | Scales and arpeggios in all keys |
Starker, János | An Organized Method of String Playing | technique | solo | vc | 1965 | | 6 | Left-hand exercises |

# added after the syllabus comparison: works at levels 1–4 that two or more boards place (rows are only ever added at the end, so keys stay)
Vivaldi, Antonio | Concerto in C major, RV 399 | concerto | orchestra | str | c. 1720 | 9 | 1 | |
Webster, Carl | Scherzo | short | piano | pf | c. 1900 | 2 | 2 | |
Squire, William Henry | Minuet, Op. 19 No. 3 | short | piano | pf | 1894 | 3 | 2 | |
Goltermann, Georg | Notturno, Op. 43 No. 3 | short | piano | pf | c. 1865 | 4 | 2 | | | Quatre morceaux caractéristiques, Op. 43
Bridge, Frank | Spring Song, H. 104 | short | piano | pf | 1912 | 3 | 2 | |
Bazelaire, Paul | Suite française, Op. 114 | suite | piano | pf | 1934 | 10 | 2 | Five pieces on old French airs |
Bloch, Ernest | Supplication, from From Jewish Life | short | piano | pf | 1924 | 3 | 3 | |
Davydov, Karl | Romance sans paroles, Op. 23 | short | piano | pf | 1877 | 4 | 3 | |
Saint-Saëns, Camille | Romance in F major, Op. 36 | short | piano,orchestra | pf/orch | 1874 | 4 | 3 | Written for horn or cello |
Popper, David | Wie einst in schöner'n Tagen, Op. 64 No. 1 | short | piano | pf | 1892 | 4 | 3 | |
Squire, William Henry | Humoresque, Op. 26 | short | piano | pf | 1897 | 3 | 3 | |
Villa-Lobos, Heitor | O canto do cisne negro | short | piano | pf | 1917 | 3 | 3 | The Song of the Black Swan |
Boismortier, Joseph Bodin de | Sonata in G minor, Op. 26 No. 5 | sonata | continuo | bc | 1729 | 8 | 3 | |
Marcello, Benedetto | Sonata in G major, Op. 1 No. 6 | sonata | continuo | bc | c. 1732 | 8 | 3 | |
Mendelssohn, Felix | Song without Words in D major, Op. 109 | short | piano | pf | 1845 | 5 | 4 | |
Bréval, Jean-Baptiste | Concerto No. 2 in D major | concerto | orchestra | orch | c. 1784 | 13 | 4 | Student concerto |
Popper, David | Gnomentanz, Op. 50 No. 2 | short | piano | pf | 1880 | 3 | 4 | |
Vivaldi, Antonio | Sonata in F major, RV 41 | sonata | continuo | bc | c. 1740 | 9 | 4 | |
Minsky, Aaron | The Train Whistle | etude | solo | vc | 1985 | 3 | 4 | | | Ten American Cello Études
Paradis, Maria Theresia von | Sicilienne (arr. for cello) | short | piano | pf | 1924 | 3 | 3 | Attributed to Paradis; probably by Samuel Dushkin |
Cui, César | Orientale, Op. 50 No. 9 (arr. for cello) | short | piano | pf | 1893 | 3 | 3 | From Kaleidoscope, for violin |
Dvořák, Antonín | Humoresque in G-flat major, Op. 101 No. 7 (arr. for cello) | short | piano | pf | 1894 | 3 | 2 | From the piano piece |
Boccherini, Luigi | Minuet, from String Quintet in E major, G. 275 (arr. for cello) | short | piano | pf | 1771 | 4 | 2 | |
`;

/** Second pass, 2026-11-10: the first proposals ran high. Set beside the syllabus levels (data/cello/benchmarks/
 * syllabus.json: exact for half the violin catalogue, within one level for nine in ten) and the violin catalogue's own
 * anchors (Mozart No. 3 = 6, Bruch and Mendelssohn = 7, the Beethoven concerto and the "Kreutzer" = 8, Brahms and
 * Tchaikovsky = 9), 15 of 87 well-placed works sat two levels above their syllabus level and 27 one above. A proposal two
 * or more above moves to one above; a short piece that a board sets whole takes that grade's level; the works no
 * board places were read again against their corrected neighbours; the studies against the violin's Kreutzer (RCM 10 =
 * 5–6) and Rode (RCM 9 = 6). Entries shared with the violin catalogue take its cello part level. */
const ADJUST: Record<string, number> = {
  b008: 8, b028: 6, b029: 7, b035: 7, b036: 7, b042: 7, b044: 7, b045: 7, b047: 6, b048: 7, b049: 7, b051: 8, b052: 7,
  b058: 7, b087: 8, b096: 8, b098: 7, b122: 5, b137: 7, b145: 4, b147: 6, b148: 8,
  b141: 3, b142: 3, b154: 3, b150: 5, b070: 6, b086: 6, b094: 6,
  b023: 8, b054: 7, b057: 7, b059: 6, b089: 6, b100: 8, b104: 9, b105: 8, b106: 9, b107: 9, b108: 9, b120: 6, b125: 7,
  b126: 7, b165: 7, b171: 5, b173: 6,
  b178: 7, b183: 5, b184: 6, b185: 6, b190: 2, b191: 4, b195: 7,
};

type Scoring = Record<string, number>;
const SCORING: Record<string, { instruments: Scoring; alternatives?: Record<string, string[]> }> = {
  vc: { instruments: { cello: 1 } },
  pf: { instruments: { cello: 1, piano: 1 } },
  bc: { instruments: { cello: 1, continuo: 1 } },
  orch: { instruments: { cello: 1, orchestra: 1 }, alternatives: { orchestra: ["piano"] } },
  str: { instruments: { cello: 1, "string-orchestra": 1 }, alternatives: { "string-orchestra": ["piano"] } },
  "orch/pf": { instruments: { cello: 1, orchestra: 1 }, alternatives: { orchestra: ["piano"] } },
  "pf/orch": { instruments: { cello: 1, piano: 1 }, alternatives: { piano: ["orchestra"] } },
  "2vc": { instruments: { cello: 2 } },
  "2vc+str": { instruments: { cello: 2, "string-orchestra": 1 }, alternatives: { "string-orchestra": ["piano"] } },
  "vn+vc": { instruments: { violin: 1, cello: 1 } },
  "va+vc": { instruments: { viola: 1, cello: 1 } },
  "vc+db": { instruments: { cello: 1, "double-bass": 1 } },
  "vn+vc+orch": { instruments: { violin: 1, cello: 1, orchestra: 1 }, alternatives: { orchestra: ["piano"] } },
  "vn+vc+pf+orch": { instruments: { violin: 1, cello: 1, piano: 1, orchestra: 1 } },
};

const works = ROWS.split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((l, i) => {
    const [composer, title, type, settings, scoring, year, minutes, level, notes = "", arranger = "", set = ""] = l.split("|").map((s) => s.trim());
    const s = SCORING[scoring];
    if (!s) throw new Error(`row ${i + 1}: unknown scoring "${scoring}" (${title})`);
    if (!composer || !title || !Number(level)) throw new Error(`row ${i + 1}: incomplete (${l})`);
    const key = `b${String(i + 1).padStart(3, "0")}`;
    return {
      key,
      composer,
      title,
      ...(arranger ? { arranger } : {}),
      type,
      settings: settings.split(","),
      instruments: s.instruments,
      ...(s.alternatives ? { alternatives: s.alternatives } : {}),
      year,
      minutes: minutes ? Number(minutes) : null,
      set: set || null,
      notes,
      proposed: ADJUST[key] ?? Number(level),
      ...(ADJUST[key] != null && ADJUST[key] !== Number(level) ? { first: Number(level) } : {}),
    };
  });

const dir = join(__dirname, "..", "..", "data/cello/benchmarks");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "proposed.json"), JSON.stringify(works, null, 1) + "\n");
const byLevel: Record<number, number> = {};
const byType: Record<string, number> = {};
for (const w of works) {
  byLevel[w.proposed] = (byLevel[w.proposed] ?? 0) + 1;
  byType[w.type] = (byType[w.type] ?? 0) + 1;
}
console.log(`${works.length} benchmarks → data/cello/benchmarks/proposed.json`);
console.log("by level:", JSON.stringify(byLevel));
console.log("by type:", JSON.stringify(byType));
