'use strict';
// =====================================================================
//  The 30 franchises (based on real NBA cities, names and colors).
//  Rosters are fictional and generated at career start.
//  tier: 1 (rebuilding) .. 5 (contender)   market: 1 small .. 3 big
// =====================================================================

const TEAM_DATA = [
  // ---------------- EAST ----------------
  { abbr: 'ATL', city: 'Atlanta', name: 'Hawks', conf: 'E', div: 'Southeast', pri: '#E03A3E', sec: '#C1D32F', alt: '#26282A', away: ['#E03A3E', '#FFFFFF'], home: ['#FFFFFF', '#E03A3E'], tier: 4, market: 2 },
  { abbr: 'BOS', city: 'Boston', name: 'Celtics', conf: 'E', div: 'Atlantic', pri: '#007A33', sec: '#BA9653', alt: '#FFFFFF', away: ['#007A33', '#FFFFFF'], home: ['#FFFFFF', '#007A33'], tier: 4, market: 3, floor: 'parquet' },
  { abbr: 'BKN', city: 'Brooklyn', name: 'Nets', conf: 'E', div: 'Atlantic', pri: '#1C1C1C', sec: '#FFFFFF', alt: '#8A8D8F', away: ['#1C1C1C', '#FFFFFF'], home: ['#FFFFFF', '#1C1C1C'], tier: 1, market: 3, floor: 'dark' },
  { abbr: 'CHA', city: 'Charlotte', name: 'Hornets', conf: 'E', div: 'Southeast', pri: '#00788C', sec: '#1D1160', alt: '#A1A1A4', away: ['#00788C', '#1D1160'], home: ['#FFFFFF', '#00788C'], tier: 2, market: 1 },
  { abbr: 'CHI', city: 'Chicago', name: 'Bulls', conf: 'E', div: 'Central', pri: '#CE1141', sec: '#1A1A1A', alt: '#FFFFFF', away: ['#CE1141', '#1A1A1A'], home: ['#FFFFFF', '#CE1141'], tier: 3, market: 3 },
  { abbr: 'CLE', city: 'Cleveland', name: 'Cavaliers', conf: 'E', div: 'Central', pri: '#860038', sec: '#FDBB30', alt: '#041E42', away: ['#860038', '#FDBB30'], home: ['#FFFFFF', '#860038'], tier: 5, market: 2 },
  { abbr: 'DET', city: 'Detroit', name: 'Pistons', conf: 'E', div: 'Central', pri: '#1D42BA', sec: '#C8102E', alt: '#BEC0C2', away: ['#1D42BA', '#C8102E'], home: ['#FFFFFF', '#C8102E'], tier: 5, market: 2 },
  { abbr: 'IND', city: 'Indiana', name: 'Pacers', conf: 'E', div: 'Central', pri: '#002D62', sec: '#FDBB30', alt: '#BEC0C2', away: ['#002D62', '#FDBB30'], home: ['#FFFFFF', '#002D62'], tier: 3, market: 1 },
  { abbr: 'MIA', city: 'Miami', name: 'Heat', conf: 'E', div: 'Southeast', pri: '#98002E', sec: '#F9A01B', alt: '#111111', away: ['#141414', '#D0103A'], home: ['#FFFFFF', '#98002E'], tier: 3, market: 3 },
  { abbr: 'MIL', city: 'Milwaukee', name: 'Bucks', conf: 'E', div: 'Central', pri: '#00471B', sec: '#EEE1C6', alt: '#0077C0', away: ['#00471B', '#EEE1C6'], home: ['#EEE1C6', '#00471B'], tier: 3, market: 1 },
  { abbr: 'NYK', city: 'New York', name: 'Knicks', conf: 'E', div: 'Atlantic', pri: '#006BB6', sec: '#F58426', alt: '#BEC0C2', away: ['#006BB6', '#F58426'], home: ['#FFFFFF', '#006BB6'], tier: 5, market: 3 },
  { abbr: 'ORL', city: 'Orlando', name: 'Magic', conf: 'E', div: 'Southeast', pri: '#0077C0', sec: '#111111', alt: '#C4CED4', away: ['#0077C0', '#111111'], home: ['#FFFFFF', '#0077C0'], tier: 4, market: 2 },
  { abbr: 'PHI', city: 'Philadelphia', name: '76ers', conf: 'E', div: 'Atlantic', pri: '#006BB6', sec: '#ED174C', alt: '#002B5C', away: ['#006BB6', '#ED174C'], home: ['#FFFFFF', '#006BB6'], tier: 4, market: 3 },
  { abbr: 'TOR', city: 'Toronto', name: 'Raptors', conf: 'E', div: 'Atlantic', pri: '#CE1141', sec: '#A1A1A4', alt: '#111111', away: ['#CE1141', '#A1A1A4'], home: ['#FFFFFF', '#CE1141'], tier: 4, market: 3 },
  { abbr: 'WAS', city: 'Washington', name: 'Wizards', conf: 'E', div: 'Southeast', pri: '#002B5C', sec: '#E31837', alt: '#C4CED4', away: ['#002B5C', '#E31837'], home: ['#FFFFFF', '#002B5C'], tier: 1, market: 2 },
  // ---------------- WEST ----------------
  { abbr: 'DAL', city: 'Dallas', name: 'Mavericks', conf: 'W', div: 'Southwest', pri: '#00538C', sec: '#B8C4CA', alt: '#002B5E', away: ['#00538C', '#FFFFFF'], home: ['#FFFFFF', '#00538C'], tier: 3, market: 3 },
  { abbr: 'DEN', city: 'Denver', name: 'Nuggets', conf: 'W', div: 'Northwest', pri: '#0E2240', sec: '#FEC524', alt: '#8B2131', away: ['#0E2240', '#FEC524'], home: ['#FFFFFF', '#0E2240'], tier: 5, market: 2 },
  { abbr: 'GSW', city: 'Golden State', name: 'Warriors', conf: 'W', div: 'Pacific', pri: '#1D428A', sec: '#FFC72C', alt: '#FFFFFF', away: ['#1D428A', '#FFC72C'], home: ['#FFFFFF', '#1D428A'], tier: 4, market: 3 },
  { abbr: 'HOU', city: 'Houston', name: 'Rockets', conf: 'W', div: 'Southwest', pri: '#CE1141', sec: '#C4CED4', alt: '#111111', away: ['#CE1141', '#FFFFFF'], home: ['#FFFFFF', '#CE1141'], tier: 5, market: 3 },
  { abbr: 'LAC', city: 'LA', name: 'Clippers', conf: 'W', div: 'Pacific', pri: '#1D428A', sec: '#C8102E', alt: '#BEC0C2', away: ['#1D428A', '#C8102E'], home: ['#FFFFFF', '#C8102E'], tier: 4, market: 3 },
  { abbr: 'LAL', city: 'Los Angeles', name: 'Lakers', conf: 'W', div: 'Pacific', pri: '#552583', sec: '#FDB927', alt: '#FFFFFF', away: ['#552583', '#FDB927'], home: ['#FDB927', '#552583'], tier: 4, market: 3 },
  { abbr: 'MEM', city: 'Memphis', name: 'Grizzlies', conf: 'W', div: 'Southwest', pri: '#5D76A9', sec: '#12173F', alt: '#F5B112', away: ['#12173F', '#5D76A9'], home: ['#FFFFFF', '#5D76A9'], tier: 3, market: 1 },
  { abbr: 'MIN', city: 'Minnesota', name: 'Timberwolves', conf: 'W', div: 'Northwest', pri: '#0C2340', sec: '#78BE20', alt: '#236192', away: ['#0C2340', '#78BE20'], home: ['#FFFFFF', '#236192'], tier: 4, market: 2 },
  { abbr: 'NOP', city: 'New Orleans', name: 'Pelicans', conf: 'W', div: 'Southwest', pri: '#0C2340', sec: '#C8102E', alt: '#85714D', away: ['#0C2340', '#C8102E'], home: ['#FFFFFF', '#0C2340'], tier: 2, market: 1 },
  { abbr: 'OKC', city: 'Oklahoma City', name: 'Thunder', conf: 'W', div: 'Northwest', pri: '#007AC1', sec: '#EF3B24', alt: '#002D62', away: ['#007AC1', '#EF3B24'], home: ['#FFFFFF', '#007AC1'], tier: 5, market: 1 },
  { abbr: 'PHX', city: 'Phoenix', name: 'Suns', conf: 'W', div: 'Pacific', pri: '#1D1160', sec: '#E56020', alt: '#111111', away: ['#1D1160', '#E56020'], home: ['#FFFFFF', '#E56020'], tier: 3, market: 2 },
  { abbr: 'POR', city: 'Portland', name: 'Trail Blazers', conf: 'W', div: 'Northwest', pri: '#E03A3E', sec: '#111111', alt: '#FFFFFF', away: ['#161616', '#E03A3E'], home: ['#FFFFFF', '#E03A3E'], tier: 3, market: 2 },
  { abbr: 'SAC', city: 'Sacramento', name: 'Kings', conf: 'W', div: 'Pacific', pri: '#5A2D81', sec: '#63727A', alt: '#111111', away: ['#5A2D81', '#C4CED4'], home: ['#FFFFFF', '#5A2D81'], tier: 2, market: 2 },
  { abbr: 'SAS', city: 'San Antonio', name: 'Spurs', conf: 'W', div: 'Southwest', pri: '#8A949A', sec: '#111111', alt: '#C4CED4', away: ['#161616', '#C4CED4'], home: ['#FFFFFF', '#161616'], tier: 5, market: 1 },
  { abbr: 'UTA', city: 'Utah', name: 'Jazz', conf: 'W', div: 'Northwest', pri: '#3C2A75', sec: '#F9A01B', alt: '#111111', away: ['#3C2A75', '#F9A01B'], home: ['#FFFFFF', '#3C2A75'], tier: 1, market: 1 },
];

// Historic / regional rivalries (bigger crowds, bonus rewards, press questions)
const RIVALS = [
  ['BOS', 'LAL'], ['LAL', 'LAC'], ['NYK', 'BKN'], ['BOS', 'PHI'], ['CHI', 'DET'], ['NYK', 'BOS'], ['GSW', 'LAL'],
  ['GSW', 'SAC'], ['DAL', 'SAS'], ['HOU', 'SAS'], ['DEN', 'UTA'], ['POR', 'SAC'], ['MIA', 'NYK'], ['MIA', 'BOS'],
  ['IND', 'NYK'], ['MIL', 'CHI'], ['OKC', 'DEN'], ['PHX', 'LAL'], ['MEM', 'NOP'], ['ATL', 'CHA'], ['WAS', 'PHI'],
  ['TOR', 'BOS'], ['CLE', 'DET'], ['ORL', 'MIA'], ['MIN', 'DEN'], ['NOP', 'HOU'], ['LAC', 'GSW'], ['CLE', 'BOS'],
  ['MIN', 'OKC'], ['UTA', 'POR'], ['CHA', 'WAS'], ['TOR', 'NYK'], ['ATL', 'MIA'], ['PHX', 'SAS'], ['MEM', 'DAL'],
];
function isRivalAbbr(a, b) { return RIVALS.some(([x, y]) => (x === a && y === b) || (x === b && y === a)); }
