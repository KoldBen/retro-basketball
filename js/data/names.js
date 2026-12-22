'use strict';
// =====================================================================
//  Name pools for fictional players and staff
// =====================================================================

const FIRST_NAMES = [
  'Aaron', 'Adrian', 'Ahmad', 'Aiden', 'Alec', 'Alonzo', 'Amari', 'Andre', 'Angelo', 'Anton', 'Ari', 'Armand', 'Austin',
  'Bakari', 'Ben', 'Blake', 'Bo', 'Brandon', 'Brennan', 'Brice', 'Bruno', 'Bryce', 'Byron', 'Caleb', 'Calvin', 'Cam',
  'Carlos', 'Carter', 'Cedric', 'Chase', 'Chris', 'Clint', 'Cody', 'Cole', 'Colin', 'Corey', 'Curtis', 'Dalton', 'Damon',
  'Dante', 'Darius', 'Darnell', 'Davion', 'Dax', 'Dejan', 'Delon', 'Demetri', 'Derek', 'Desmond', 'Devin', 'Dion',
  'Dominic', 'Donovan', 'Drew', 'Dwayne', 'Eli', 'Elijah', 'Emeka', 'Emil', 'Emmanuel', 'Enzo', 'Eric', 'Evan', 'Ezra',
  'Felix', 'Femi', 'Finn', 'Gabe', 'Garrett', 'Gavin', 'Gerald', 'Grady', 'Grant', 'Hakeem', 'Hank', 'Hassan',
  'Hector', 'Ian', 'Ibrahim', 'Isaac', 'Isaiah', 'Ivan', 'Jabari', 'Jace', 'Jalen', 'Jamal', 'Jamar', 'Jared', 'Jarrett',
  'Javon', 'Jaylen', 'Jerome', 'Jett', 'Joel', 'Jonah', 'Jordan', 'Josh', 'Jude', 'Julian', 'Justin', 'Kai', 'Kareem',
  'Keegan', 'Keith', 'Kelvin', 'Kendall', 'Kenji', 'Kevon', 'Khalil', 'Kobe', 'Kofi', 'Kris', 'Kyle', 'Lamar', 'Lance',
  'Leon', 'Levi', 'Lonnie', 'Luca', 'Lucas', 'Luis', 'Luka', 'Malik', 'Marco', 'Marcus', 'Mario', 'Markus', 'Mason',
  'Mateo', 'Max', 'Micah', 'Miles', 'Milos', 'Moses', 'Nate', 'Nico', 'Nikola', 'Noah', 'Obi', 'Omar', 'Oscar', 'Otis',
  'Owen', 'Pascal', 'Patrick', 'Pierre', 'Quentin', 'Quincy', 'Rafael', 'Rashad', 'Ray', 'Reggie', 'Rex', 'Rico', 'Riley',
  'Rodney', 'Roman', 'Ronnie', 'Rudy', 'Ryan', 'Sam', 'Santiago', 'Scottie', 'Sean', 'Seth', 'Shane', 'Sidney', 'Silas',
  'Spencer', 'Stefan', 'Sterling', 'Taj', 'Tariq', 'Terrence', 'Theo', 'Tobias', 'Tony', 'Trae', 'Travis', 'Trent', 'Trey',
  'Tristan', 'Ty', 'Tyrese', 'Tyson', 'Victor', 'Vince', 'Wade', 'Walker', 'Wes', 'Will', 'Xavier', 'Yuki', 'Zach', 'Zion',
];

const LAST_NAMES = [
  'Abbott', 'Adams', 'Alexander', 'Allen', 'Alvarez', 'Anderson', 'Armstrong', 'Arnold', 'Atkins', 'Bailey',
  'Baker', 'Banks', 'Barnes', 'Barrett', 'Bell', 'Bennett', 'Bishop', 'Blackwell', 'Booker', 'Boyd', 'Bradley', 'Brewer',
  'Brooks', 'Brown', 'Bryant', 'Burke', 'Burns', 'Butler', 'Caldwell', 'Campbell', 'Carroll', 'Carter', 'Castillo',
  'Chambers', 'Chandler', 'Clarke', 'Cole', 'Coleman', 'Collins', 'Cooper', 'Cortez', 'Crawford', 'Cross', 'Cruz',
  'Cunningham', 'Daniels', 'Davidson', 'Dawson', 'Diallo', 'Diaz', 'Dixon', 'Douglas', 'Drummond', 'Dunn',
  'Duval', 'Edwards', 'Ellis', 'Emerson', 'Evans', 'Ferguson', 'Fields', 'Fisher', 'Fleming', 'Flores', 'Ford', 'Foster',
  'Fox', 'Francis', 'Franklin', 'Freeman', 'Fuller', 'Garcia', 'Garland', 'Gibson', 'Gilbert', 'Gordon', 'Graham', 'Grant',
  'Graves', 'Green', 'Griffin', 'Hale', 'Hall', 'Hamilton', 'Hampton', 'Hardy', 'Harper', 'Harris', 'Hart', 'Hawkins',
  'Hayes', 'Henderson', 'Hendrix', 'Hill', 'Holland', 'Holmes', 'Hopkins', 'Horton', 'Howard', 'Hudson', 'Hughes', 'Hunt',
  'Hunter', 'Ingram', 'Irving', 'Jackson', 'James', 'Jefferson', 'Jenkins', 'Jennings', 'Johnson', 'Jones',
  'Jordan', 'Kane', 'Keller', 'Kelly', 'Kennedy', 'King', 'Knight', 'Kovac', 'Lambert', 'Lane', 'Lawson', 'Lee', 'Lewis',
  'Lindqvist', 'Little', 'Lopez', 'Love', 'Lowe', 'Lyons', 'Mack', 'Maddox', 'Malone', 'Mann', 'Marshall', 'Martin',
  'Mathis', 'Maxwell', 'Mbeki', 'McBride', 'McCoy', 'McDaniel', 'Mendez', 'Miles', 'Miller', 'Mills', 'Mitchell', 'Monroe',
  'Moore', 'Morales', 'Morgan', 'Morris', 'Moss', 'Murphy', 'Murray', 'Nash', 'Nelson', 'Newton', 'Nichols', 'Noel',
  'Norris', 'Nwosu', 'Okafor', 'Okoro', 'Oliver', 'Olsen', 'Ortiz', 'Owens', 'Palmer', 'Park', 'Parker', 'Patterson',
  'Payne', 'Pearson', 'Perez', 'Perkins', 'Perry', 'Peters', 'Petrovic', 'Phillips', 'Pierce', 'Porter', 'Powell',
  'Price', 'Quinn', 'Ramirez', 'Randle', 'Ray', 'Reed', 'Reese', 'Reid', 'Reyes', 'Rhodes', 'Rice', 'Richards', 'Riley',
  'Rivera', 'Roberts', 'Robinson', 'Rodgers', 'Rogers', 'Ross', 'Russell', 'Ryan', 'Sanders', 'Santos', 'Saunders',
  'Schmidt', 'Scott', 'Sharpe', 'Shaw', 'Silva', 'Simmons', 'Simpson', 'Sims', 'Slater', 'Smart', 'Smith', 'Snyder',
  'Spencer', 'Stanley', 'Steele', 'Stephens', 'Stewart', 'Stone', 'Strickland', 'Sullivan', 'Sutton', 'Swanson', 'Tanaka',
  'Tate', 'Taylor', 'Terry', 'Thomas', 'Thompson', 'Torres', 'Tucker', 'Turner', 'Valdez', 'Vance', 'Vaughn', 'Vega',
  'Wagner', 'Walker', 'Wallace', 'Walsh', 'Walton', 'Ward', 'Warren', 'Washington', 'Watkins', 'Watson', 'Webb', 'Wells',
  'West', 'Wheeler', 'White', 'Whitfield', 'Wiggins', 'Wilkins', 'Williams', 'Willis', 'Wilson', 'Winslow', 'Wise',
  'Wolfe', 'Wood', 'Woods', 'Wright', 'Young', 'Zeller', 'Nowak', 'Okonkwo', 'Achebe', 'Sato',
];

const COLLEGES = [
  'Lakeshore St.', 'Riverside U.', 'Central Tech', 'Northern A&M', 'Pacific Coast', 'Mountain West', 'Bayview',
  'Southern Poly', 'Great Plains', 'Eastfield', 'Kingsbridge', 'Redwood', 'Silver Valley', 'Ironwood St.', 'Harbor City',
  'Prairie View St.', 'Granite U.', 'Sun Valley', 'Capital City', 'Desert State', 'Pinecrest', 'Ocean State',
  'Blue Ridge', 'Highland Tech', 'Midland', 'Westbrook', 'Coastal Carolina St.', 'Twin Rivers', 'Summit U.',
  'G-League Elite', 'Overtime Elite', 'France', 'Serbia', 'Spain', 'Australia', 'Nigeria', 'Canada', 'Germany',
  'Lithuania', 'Senegal', 'Japan', 'Brazil', 'Greece', 'Slovenia', 'Turkey', 'Cameroon', 'Argentina', 'Latvia',
];

// Avoid generating the exact names of famous real players
const NAME_BLOCKLIST = new Set([
  'KOBE BRYANT', 'TRAE YOUNG', 'JALEN GREEN', 'JAYLEN BROWN', 'SCOTTIE BARNES', 'DARIUS GARLAND', 'CAM JOHNSON',
  'JAMAL MURRAY', 'JOSH HART', 'JOSH GREEN', 'JARRETT ALLEN', 'KYLE ANDERSON', 'TREY MURPHY', 'KEEGAN MURRAY',
  'JALEN WILLIAMS', 'JALEN JOHNSON', 'MARCUS SMART', 'DEREK FISHER', 'ANDRE MILLER', 'RAY ALLEN', 'REGGIE MILLER',
  'GRANT HILL', 'ISAIAH THOMAS', 'MOSES MALONE', 'KRIS DUNN', 'AARON GORDON', 'ERIC GORDON', 'CALEB MARTIN',
  'CODY MARTIN', 'GRANT WILLIAMS', 'TRISTAN THOMPSON', 'DONOVAN MITCHELL', 'DEVIN BOOKER', 'TYSON CHANDLER',
  'REGGIE JACKSON', 'ZACH COLLINS', 'TOBIAS HARRIS', 'NATE ROBINSON', 'BRANDON CLARKE', 'MILES MCBRIDE',
  'JARED BUTLER', 'TERRENCE ROSS', 'DEVIN CARTER', 'KAI JONES', 'ISAIAH JACKSON', 'JALEN SMITH', 'NIKOLA JOKIC',
  'LUKA DONCIC', 'VINCE CARTER', 'CHRIS WEBBER', 'SCOTTIE PIPPEN', 'DWAYNE WADE', 'LAMAR ODOM', 'BEN SIMMONS',
  'KYLE LOWRY', 'MICHAEL JORDAN', 'ANTHONY DAVIS', 'JAMES HARDEN', 'ANDRE IGUODALA', 'MALIK MONK', 'ISAAC OKORO',
  'COLE ANTHONY', 'LONNIE WALKER', 'JALEN SUGGS', 'NICO MANNION', 'DESMOND BANE', 'MARCUS MORRIS', 'TRAVIS SCOTT',
]);
