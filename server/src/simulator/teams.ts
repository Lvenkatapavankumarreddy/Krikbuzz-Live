export interface SeedPlayer {
  name: string;
  team: string;
  teamCode: string;
  role: 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';
  battingOrder: number;
}

export const DEFAULT_DEMO_MATCH = {
  id: 'demo',
  team1: 'India',
  team2: 'Australia',
  team1Code: 'IND',
  team2Code: 'AUS',
  format: 'T20',
  maxOvers: 20,
  venue: 'Krikbuzz Arena, Mumbai',
};

export const INDIA_SQUAD: SeedPlayer[] = [
  { name: 'Rohit Sharma', team: 'India', teamCode: 'IND', role: 'BATTER', battingOrder: 1 },
  { name: 'Yashasvi Jaiswal', team: 'India', teamCode: 'IND', role: 'BATTER', battingOrder: 2 },
  { name: 'Virat Kohli', team: 'India', teamCode: 'IND', role: 'BATTER', battingOrder: 3 },
  { name: 'Suryakumar Yadav', team: 'India', teamCode: 'IND', role: 'BATTER', battingOrder: 4 },
  { name: 'Rishabh Pant', team: 'India', teamCode: 'IND', role: 'WICKET_KEEPER', battingOrder: 5 },
  { name: 'Hardik Pandya', team: 'India', teamCode: 'IND', role: 'ALL_ROUNDER', battingOrder: 6 },
  { name: 'Ravindra Jadeja', team: 'India', teamCode: 'IND', role: 'ALL_ROUNDER', battingOrder: 7 },
  { name: 'Axar Patel', team: 'India', teamCode: 'IND', role: 'ALL_ROUNDER', battingOrder: 8 },
  { name: 'Jasprit Bumrah', team: 'India', teamCode: 'IND', role: 'BOWLER', battingOrder: 9 },
  { name: 'Arshdeep Singh', team: 'India', teamCode: 'IND', role: 'BOWLER', battingOrder: 10 },
  { name: 'Kuldeep Yadav', team: 'India', teamCode: 'IND', role: 'BOWLER', battingOrder: 11 },
];

export const AUSTRALIA_SQUAD: SeedPlayer[] = [
  { name: 'Travis Head', team: 'Australia', teamCode: 'AUS', role: 'BATTER', battingOrder: 1 },
  { name: 'David Warner', team: 'Australia', teamCode: 'AUS', role: 'BATTER', battingOrder: 2 },
  { name: 'Mitchell Marsh', team: 'Australia', teamCode: 'AUS', role: 'ALL_ROUNDER', battingOrder: 3 },
  { name: 'Glenn Maxwell', team: 'Australia', teamCode: 'AUS', role: 'ALL_ROUNDER', battingOrder: 4 },
  { name: 'Marcus Stoinis', team: 'Australia', teamCode: 'AUS', role: 'ALL_ROUNDER', battingOrder: 5 },
  { name: 'Josh Inglis', team: 'Australia', teamCode: 'AUS', role: 'WICKET_KEEPER', battingOrder: 6 },
  { name: 'Tim David', team: 'Australia', teamCode: 'AUS', role: 'BATTER', battingOrder: 7 },
  { name: 'Pat Cummins', team: 'Australia', teamCode: 'AUS', role: 'BOWLER', battingOrder: 8 },
  { name: 'Mitchell Starc', team: 'Australia', teamCode: 'AUS', role: 'BOWLER', battingOrder: 9 },
  { name: 'Josh Hazlewood', team: 'Australia', teamCode: 'AUS', role: 'BOWLER', battingOrder: 10 },
  { name: 'Adam Zampa', team: 'Australia', teamCode: 'AUS', role: 'BOWLER', battingOrder: 11 },
];

export function getTeamCode(teamName: string): string {
  if (teamName.toLowerCase() === 'india') return 'IND';
  if (teamName.toLowerCase() === 'australia') return 'AUS';
  return teamName.slice(0, 3).toUpperCase();
}
