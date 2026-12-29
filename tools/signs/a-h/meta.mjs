// Metadata per sign (SPEC §3.5). Scope wording follows sources/rvv-english-2024.txt; nl = RVV 1990 Appendix 1.
export const META = {};
// code, name, shape, exam, confusedWith (space separated), nl, meaning, tip
function m(code, name, shape, exam, conf, nl, meaning, tip) {
  META[code] = { name, shape, exam, confusedWith: conf ? conf.split(' ') : [], nl, meaning, tip };
}

// ---- A: speed ------------------------------------------------------------------------------
m('A1', 'Speed limit (here 50 km/h)', 'circle', 3, 'A4 A2 A3', 'Maximumsnelheid',
  'You may not drive faster than the number shown, in km/h (here 50). It is a legal limit, not advice.',
  'If a vehicle class has a lower legal limit (e.g. car with trailer: 90), that lower limit still applies, even when the sign shows more.');
const limit = (n, exam, tip) => m(`A1-${n}`, `Speed limit ${n} km/h`, 'circle', exam, 'A4 A2 A1', `Maximumsnelheid ${n} km per uur`,
  `You may not drive faster than ${n} km/h. It applies until another speed sign or an end-of-limit sign changes it.`, tip);
limit(30, 3, 'A single round 30 sign is not a 30 zone: a zone board (with the word ZONE) holds for the whole area until the end-of-zone board.');
limit(60, 2, 'Typical for rural access roads. The general limit outside built-up areas is 80 km/h, so without this sign or a 60 zone you may not assume 60.');
limit(70, 2, 'Used to lower the limit outside, or raise it inside, a built-up area. A car is bound by it in both cases.');
limit(80, 2, '80 is the general limit on ordinary roads outside built-up areas; expressways are 100 and motorways 130 unless signed lower.');
limit(100, 2, '100 is the general limit on an expressway (autoweg); on motorways it often appears with a sub-plate giving the hours it applies.');
limit(120, 1, 'A posted 120 does not help a car with trailer: its own limit of 90 km/h (up to 3500 kg trailer) still applies.');
limit(130, 1, '130 is the highest general limit, only on motorways. Check sub-plates: many stretches allow it only at certain hours.');
m('A1-30zone', '30 km/h zone', 'rectangle', 3, 'A1-30 G5 A1-60zone', 'Zone met maximumsnelheid van 30 km per uur',
  'Start of a zone with a 30 km/h limit. The limit applies on every road in the zone until the end-of-zone board.',
  'Turning into another street does not end the limit. A 30 zone is not a home zone (erf), and priority to the right usually applies unless signs say otherwise.');
m('A1-30zoneEnd', 'End of 30 km/h zone', 'rectangle', 2, 'A1-30zone A2', 'Einde zone met maximumsnelheid van 30 km per uur',
  'The 30 km/h zone ends here. The normal limit for the road applies again (50 km/h for motor vehicles in a built-up area).',
  'Greyed-out symbol with black bars means "end". The new limit depends on where you are, not automatically 50.');
m('A1-60zone', '60 km/h zone', 'rectangle', 2, 'A1-60 A1-30zone', 'Zone met maximumsnelheid van 60 km per uur',
  'Start of a zone with a 60 km/h limit, usually on rural roads. It applies on all roads in the zone until the end-of-zone board.',
  'The sign is not repeated at each junction: the 60 km/h limit keeps applying after you turn, as long as you stay in the zone.');
m('A2', 'End of speed limit', 'circle', 3, 'F8 A1 A5', 'Einde maximumsnelheid',
  'The posted speed limit ends here. The general limit for the road and your vehicle applies again.',
  'It does not mean unlimited speed: 50 in built-up areas, 80 on ordinary roads, 100 on expressways, 130 on motorways for a car.');
m('A3', 'Electronic speed limit', 'square', 2, 'A1 F9 A4', 'Maximumsnelheid op een elektronisch signaleringsbord',
  'Speed limit shown on an electronic panel (here 70). It is a compulsory maximum for the road or lane it applies to.',
  'If a fixed sign and an electronic panel show different limits, the lowest one applies.');
m('A4', 'Advisory speed', 'square', 3, 'A1 A5', 'Adviessnelheid',
  'Recommended speed (here 50 km/h), for example before a bend. It is advice: driving faster is not by itself a speeding offence, if you can still stop in time.',
  'Blue square = advice, red circle = legal limit. You must still adapt your speed to what you can see and stop within that distance.');
m('A5', 'End of advisory speed', 'square', 2, 'A2 A4 G4', 'Einde adviessnelheid',
  'The recommended speed ends here. The legal limits stay as they were.',
  'It only cancels advice; it does not change any speed limit.');

// ---- B: priority ---------------------------------------------------------------------------
m('B1', 'Priority road', 'diamond', 3, 'B2 B3', 'Voorrangsweg',
  'You are on a priority road: drivers joining or crossing it from side roads must give you priority, until the end-of-priority-road sign.',
  'Outside built-up areas you may not park on the carriageway of a priority road. When turning off you must still let traffic going straight on the same road go first.');
m('B2', 'End of priority road', 'diamond', 3, 'B1 F8 A2', 'Einde voorrangsweg',
  'The priority road ends here. At the following junctions the normal rules apply, such as priority to traffic from the right, unless signs or markings say otherwise.',
  'People keep driving as if they have priority. After this sign, expect to give way to drivers from the right.');
m('B3', 'Priority at next crossroads', 'triangle-up', 3, 'B4 B5 J8 B1', 'Voorrangskruispunt',
  'At the coming crossroads drivers from both side roads must give you priority.',
  'It covers that junction only, not the whole road. Thick line = you, thin line = the road that must give way.');
m('B4', 'Priority over side road from left', 'triangle-up', 2, 'B5 B3 J8', 'Voorrangskruispunt (zijweg links)',
  'At the coming junction drivers from the side road on the left must give you priority.',
  'Read which side the thin line is on. The sign is valid for that one junction.');
m('B5', 'Priority over side road from right', 'triangle-up', 3, 'B4 B3 J8', 'Voorrangskruispunt (zijweg rechts)',
  'At the coming junction drivers from the side road on the right must give you priority.',
  'This overrides priority to the right at that junction: the driver coming from your right has to wait.');
m('B6', 'Give way', 'triangle-down', 3, 'B7 J37', 'Verleen voorrang aan bestuurders op de kruisende weg',
  'Give priority to all drivers on the road you are joining or crossing, including cyclists and moped riders. Stop only if needed.',
  'No obligation to stop. "Drivers" includes cyclists and horse riders but not pedestrians.');
m('B7', 'Stop and give way', 'octagon', 3, 'B6 F10', 'Stop; verleen voorrang aan bestuurders op de kruisende weg',
  'You must come to a complete stop and then give priority to all drivers on the road you are joining or crossing.',
  'You must stop even if the road is clearly empty, at the stop line if there is one. Slowly rolling through is an offence.');

// ---- C: closed roads -----------------------------------------------------------------------
m('C1', 'Closed in both directions', 'circle', 3, 'C2 C12 F10', 'Gesloten in beide richtingen voor voertuigen, ruiters en geleiders van rij- of trekdieren of vee',
  'Road closed in both directions to vehicles, horse riders and people leading animals or cattle. Cars and bicycles may not enter.',
  'Bicycles are vehicles too, so cyclists must get off and walk. Pedestrians may pass. Check sub-plates for exceptions.');
m('C2', 'No entry', 'circle', 3, 'C1 F10', 'Eenrichtingsweg, in deze richting gesloten voor voertuigen, ruiters en geleiders van rij- of trekdieren of vee',
  'No entry from this side for vehicles, horse riders and people leading animals or cattle.',
  'Traffic may still come towards you from the other end. A sub-plate often exempts cyclists, so expect them head-on.');
m('C3', 'One-way road (ahead)', 'square', 3, 'D4 C4 L8', 'Eenrichtingsweg',
  'You are on or entering a one-way road; traffic moves in the direction of the arrow.',
  'Blue square informs (one-way); blue circle with the same arrow (D4) orders you to go straight on.');
m('C4', 'One-way road (arrow sideways)', 'rectangle', 2, 'C3 D5', 'Eenrichtingsweg',
  'The road you are about to reach is one-way in the direction of the arrow.',
  'Placed facing the junction: you may only turn in the arrow direction, but cyclists may be exempted and come from the other side.');
m('C5', 'Entry permitted, two-way traffic', 'square', 1, 'F6 J29', 'Inrijden toegestaan',
  'Entry is permitted; expect traffic in both directions.',
  'Both arrows are white: nobody gets priority. With one red arrow it is F6, which gives you priority over oncoming traffic.');
m('C6', 'No motor vehicles over two wheels', 'circle', 3, 'C12 C11 G3', 'Gesloten voor motorvoertuigen op meer dan twee wielen',
  'No access for motor vehicles with more than two wheels, such as cars and vans. Two-wheeled motorcycles may enter.',
  'The car symbol does not mean "all motor vehicles": motorcycles, mopeds and bicycles may still pass.');
m('C7', 'No lorries', 'circle', 2, 'C7b C7a', 'Gesloten voor vrachtauto\'s',
  'No access for goods vehicles (lorries).',
  'A van with a permitted maximum weight up to 3500 kg is not a lorry, and a car (B licence) is not affected.');
m('C7a', 'No buses', 'circle', 1, 'C7b C7', 'Gesloten voor autobussen',
  'Closed to buses.', 'Only buses are excluded; cars and lorries are not affected by this sign.');
m('C7b', 'No buses or lorries', 'circle', 1, 'C7 C7a', 'Gesloten voor autobussen en vrachtauto\'s',
  'Closed to buses and lorries.', 'Two symbols, two categories. Cars and vans may still enter.');
m('C8', 'No slow motor vehicles (25 km/h)', 'circle', 2, 'C9', 'Gesloten voor motorvoertuigen die niet sneller kunnen of mogen rijden dan 25 km/h',
  'No access for motor vehicles that cannot or may not go faster than 25 km/h, such as tractors.',
  'The tractor symbol covers all slow motor vehicles, not only tractors. It does not affect your car.');
m('C9', 'No slow traffic, cyclists or mopeds', 'circle', 2, 'C8 C15', 'Gesloten voor ruiters, vee, wagens, motorvoertuigen die niet sneller kunnen of mogen rijden dan 25 km/h, brommobielen, fietsen, bromfietsen en gehandicaptenvoertuigen',
  'No access for riders, cattle, wagons, motor vehicles limited to 25 km/h or less, microcars, bicycles, mopeds and invalid carriages.',
  'Ordinary cars and motorcycles may enter; the microcar (45 km/h car) may not.');
m('C10', 'No motor vehicles with trailer', 'circle', 2, 'C7 C12', 'Gesloten voor motorvoertuigen met aanhangwagen',
  'No access for motor vehicles towing a trailer.',
  'This includes your car with even a small trailer or a caravan.');
m('C11', 'No motorcycles', 'circle', 2, 'C13 C12', 'Gesloten voor motorfietsen',
  'No access for motorcycles.', 'A rider with a helmet means motorcycle. The moped symbol (no rider) is C13.');
m('C12', 'No motor vehicles', 'circle', 3, 'C6 C1 C11', 'Gesloten voor alle motorvoertuigen',
  'No access for any motor vehicle: cars, motorcycles and other motor vehicles.',
  'Mopeds and bicycles are not "motor vehicles" in the regulations, so they may enter.');
m('C13', 'No mopeds', 'circle', 2, 'C11 C15 G12a', 'Gesloten voor bromfietsen en gehandicaptenvoertuigen met in werking zijnde motor',
  'No access for mopeds, motor-assisted bicycles (snorfiets) or motor-powered invalid carriages.',
  'The symbol without a rider is a moped. Ordinary bicycles may still pass.');
m('C14', 'No cycling', 'circle', 2, 'C15 G11', 'Gesloten voor fietsen en voor gehandicaptenvoertuigen zonder motor',
  'No access for bicycles or non-motorised invalid carriages.',
  'Red ring with bicycle forbids cycling; blue disc with bicycle (G11) makes the path compulsory.');
m('C15', 'No bicycles or mopeds', 'circle', 2, 'C14 C13 G12a', 'Gesloten voor fietsen, bromfietsen en gehandicaptenvoertuigen',
  'No access for bicycles, mopeds and invalid carriages.', 'Do not confuse with G12a, the blue disc that sends cyclists and mopeds onto that path.');
m('C16', 'No pedestrians', 'circle', 2, 'G7 J23', 'Gesloten voor voetgangers',
  'No access for pedestrians.', 'It applies to people on foot, including someone pushing a bicycle, and not to vehicles.');
m('C17', 'Maximum vehicle length', 'circle', 2, 'C18 C19', 'Gesloten voor voertuigen en samenstellen van voertuigen die, met inbegrip van de lading, langer zijn dan op het bord is aangegeven',
  'No access for vehicles or combinations longer, including the load, than shown (here 10 m).',
  'Car plus caravan counts as one combination, and the load sticking out counts too.');
m('C18', 'Maximum vehicle width', 'circle', 2, 'C19 C17', 'Gesloten voor voertuigen die, met inbegrip van de lading, breder zijn dan op het bord is aangegeven',
  'No access for vehicles wider, including the load, than shown (here 2.3 m).',
  'Arrowheads at the left and right = width; at top and bottom = height. Load and mirrors on your caravan matter.');
m('C19', 'Maximum vehicle height', 'circle', 3, 'C18 C17', 'Gesloten voor voertuigen die, met inbegrip van de lading, hoger zijn dan op het bord is aangegeven',
  'No access for vehicles higher, including the load, than shown (here 3.1 m).',
  'Arrowheads top and bottom = height. Count a roof box or bicycles on the roof.');
m('C20', 'Maximum axle load', 'circle', 1, 'C21', 'Gesloten voor voertuigen waarvan de aslast hoger is dan op het bord is aangegeven',
  'No access for vehicles with an axle load greater than shown (here 4.8 t).',
  'It is the weight on one axle, not the total weight (C21).');
m('C21', 'Maximum total weight', 'circle', 2, 'C20', 'Gesloten voor voertuigen en samenstellen van voertuigen waarvan de totaalmassa hoger is dan op het bord is aangegeven',
  'No access for vehicles or combinations with a total weight greater than shown (here 5.4 t).',
  'For a combination, car and trailer weights are added together.');
m('C22', 'No hazardous-substance transport', 'circle', 1, 'C7 K14', 'Gesloten voor voertuigen met bepaalde gevaarlijke stoffen',
  'No access for vehicles carrying hazardous substances.', 'The red panel on the vehicle symbol marks dangerous goods; it is not about lorries in general.');
m('C22a', 'Environmental zone (old sign)', 'circle', 1, 'C22b C22e', 'Milieuzone (oud bord)',
  'Old design: it closed an environmental zone to diesel vehicles that did not meet the emission rules. Since 2026 such zones have a new sign (C22e) with plates.',
  'Do not expect this as the current sign: since 2026 look for the new zone sign with a car and exhaust, and read the plates below it.');
m('C22b', 'End of environmental zone (old sign)', 'circle', 1, 'C22a F8', 'Einde milieuzone (oud bord)',
  'Old design that marked the end of an environmental zone.',
  'Since 2026 zones are signed with a new sign, C22e at the start and C22f at the end. Three black bars mean a restriction ends.');
m('C22e', 'Emission zone (new sign from 2026)', 'rectangle', 2, 'C22a C6', 'Geslotenverklaring vanwege emissie-eisen (zone)',
  'Start of an emission zone (environmental or zero-emission zone). The plates below show which vehicles and emission classes may not enter.',
  'It does not close the road to every car: the plates decide who is banned. The same sign is used for both kinds of zone. Our drawing is simplified: on the street, read the plates.');
m('C23-01', 'Rush-hour lane open', 'rectangle', 2, 'C23-02 C23-03', 'Spitsstrook open',
  'The hard shoulder is open as a rush-hour lane and may be driven on.',
  'You may only use the shoulder as a lane while the sign shows it open.');
m('C23-02', 'Clear the rush-hour lane', 'rectangle', 2, 'C23-01 C23-03', 'Spitsstrook vrijmaken',
  'The rush-hour lane is about to close: leave it and merge to the left.',
  'The bent arrow means move out of that lane now; do not stay until it is crossed out.');
m('C23-03', 'Rush-hour lane closed', 'rectangle', 2, 'C23-01 C23-02', 'Spitsstrook dicht',
  'The rush-hour lane is closed; it is a hard shoulder again.', 'Red line through the lane: driving there is forbidden, it is for emergencies only.');

// ---- D: mandatory directions ---------------------------------------------------------------
m('D1', 'Roundabout: follow the direction', 'circle', 3, 'J9', 'Rotonde; verplichte rijrichting',
  'Roundabout: you must drive round it in the direction of the arrows (anticlockwise).',
  'D1 alone gives no priority. Who goes first depends on give-way signs or shark\'s teeth; without them, traffic from the right has priority.');
m('D2', 'Pass on the indicated side', 'circle', 3, 'D3 D5', 'Gebod voor alle bestuurders het bord voorbij te gaan aan de zijde die de pijl aangeeft',
  'All drivers must pass the sign on the side the arrow points to (right as shown; left if the arrow is mirrored).',
  'The slanting arrow is not a "turn here" order: it tells you which side of the obstacle to pass.');
m('D3', 'Pass on either side', 'circle', 2, 'D2 D7', 'Bord mag aan beide zijden worden voorbijgegaan',
  'You may pass the sign or obstacle on either side.', 'Arrows pointing down = pass either side; D7 with arrows up and outward means turn left or right.');
m('D4', 'Straight ahead only', 'circle', 3, 'C3 D6', 'Gebod tot het volgen van de rijrichting die op het bord is aangegeven (rechtdoor)',
  'You must drive straight ahead.', 'Blue circle = order. The blue square with the same arrow (C3) only says the road is one-way.');
m('D5', 'Turn right only', 'circle', 3, 'C4 D2', 'Gebod tot het volgen van de rijrichting die op het bord is aangegeven (rechtsaf)',
  'You must follow the direction shown: turn right (a mirrored sign means turn left).',
  'Check sub-plates: cyclists or buses are often exempted and may go other ways.');
m('D6', 'Straight ahead or turn right', 'circle', 2, 'D7 D4', 'Gebod tot het volgen van een van de rijrichtingen die op het bord zijn aangegeven (rechtdoor of rechtsaf)',
  'You must take one of the shown directions: straight ahead or right (mirrored: left).',
  'What is not drawn is forbidden: no left turn and no U-turn.');
m('D7', 'Turn left or right', 'circle', 2, 'D6 D3', 'Gebod tot het volgen van een van de rijrichtingen die op het bord zijn aangegeven (linksaf of rechtsaf)',
  'You must turn either left or right.', 'Straight ahead is not allowed, even if a road or drive continues there.');
m('D8', 'Make the U-turn shown', 'circle', 1, 'F7 D5', 'Gebod tot het volgen van de rijrichting die op het bord is aangegeven (keren)',
  'You must follow the direction shown by the arrow: turn back.', 'Blue means you must; the red-ring version (F7) means U-turns are forbidden.');

// ---- E: parking and stopping ---------------------------------------------------------------
m('E1', 'No parking', 'circle', 3, 'E2 E1-zone', 'Parkeerverbod',
  'No parking on the side of the road where the sign stands. Stopping to let passengers in or out, or to load and unload goods, is allowed.',
  'One bar = no parking, cross = no stopping. Waiting for someone who is not getting in right now counts as parking.');
m('E2', 'No stopping', 'circle', 3, 'E1', 'Verbod stil te staan',
  'No stopping on the side of the road where the sign stands, not even briefly to drop someone off or unload.',
  'Standing still because traffic forces you to is allowed. The sign says nothing about the other side of the road.');
m('E3', 'No parking of bicycles and mopeds', 'circle', 1, 'E1 C15', 'Verbod fietsen en bromfietsen te plaatsen',
  'Do not park bicycles or mopeds here.', 'It is about leaving bicycles and mopeds standing, not about riding past, and not about cars.');
m('E1-zone', 'No-parking zone', 'rectangle', 2, 'E1 E10 E1-zoneEnd', 'Parkeerverbodzone',
  'Start of a zone where parking is prohibited. The ban applies throughout the zone until the end-of-zone board.',
  'It is not limited to one street or one side. Designated parking spaces inside the zone may still be used.');
m('E1-zoneEnd', 'End of no-parking zone', 'rectangle', 1, 'E1-zone E11', 'Einde parkeerverbodzone',
  'The no-parking zone ends here.', 'Normal parking rules still apply, e.g. no parking within 5 metres of a junction.');
m('E4', 'Parking area', 'square', 2, 'E8 E9', 'Parkeergelegenheid',
  'Parking area. A sub-plate may limit the days or hours, or how you must park.',
  'Read the sub-plate: times or vehicle types limit who may park and when. If bays are marked, park only inside them.');
m('E5', 'Taxi rank', 'rectangle', 1, 'E8 E9', 'Taxistandplaats',
  'Parking place reserved for taxis.', 'You may not park here with a private car, but stopping briefly to let a passenger out is not parking.');
m('E6', 'Disabled parking', 'rectangle', 2, 'E8 E9', 'Gehandicaptenparkeerplaats',
  'Parking place for disabled drivers or passengers with a disabled parking card; it can be reserved for one registration.',
  'Without a valid card you may not park here, not even for a minute while staying in the car.');
m('E7', 'Loading and unloading bay', 'rectangle', 3, 'E8 E4', 'Gelegenheid bestemd voor het onmiddellijk laden en lossen van goederen',
  'Space reserved for immediately loading and unloading goods.',
  'Parking is forbidden here. Unloading must go on continuously; letting passengers in or out is also not parking.');
m('E8', 'Parking for the shown vehicle type', 'rectangle', 2, 'E4 E9', 'Parkeergelegenheid alleen bestemd voor de op het bord aangegeven voertuigcategorie of groep voertuigen',
  'Parking only for the category or group of vehicles shown (here passenger cars).',
  'If your vehicle is not the category on the sign, you may not park there.');
m('E9', 'Permit holders only', 'rectangle', 2, 'E8 E6', 'Parkeergelegenheid alleen bestemd voor vergunninghouders',
  'Parking only for holders of a permit for these spaces.', '"Vergunninghouders" means permit holders: a visitor without that permit may not park.');
m('E10', 'Parking disc zone', 'rectangle', 3, 'E11 E4 E1-zone', 'Parkeerschijfzone',
  'Start of a parking disc zone. Park only in marked spaces or at a blue line; at a blue line a motor vehicle with more than two wheels needs a visible disc.',
  'Parking elsewhere in the zone is forbidden. The arrival time may be rounded up to the next hour or half hour.');
m('E11', 'End of parking disc zone', 'rectangle', 1, 'E10 E1-zoneEnd', 'Einde parkeerschijfzone',
  'The parking disc zone ends here.', 'Grey with black bars means the zone is over; no disc is needed beyond it.');
m('E12', 'Park and ride', 'rectangle', 2, 'E13 E4', 'Parkeergelegenheid ten behoeve van overstappers op het openbaar vervoer',
  'Parking for people transferring to public transport (P+R).', 'It is meant for transferring to public transport, not for ordinary long-stay parking.');
m('E13', 'Carpool parking', 'rectangle', 2, 'E12 E4', 'Parkeergelegenheid ten behoeve van carpoolers',
  'Parking for people who share a car.', 'Intended only for car sharers, not for anyone visiting the area.');

// ---- F: other prohibitions and orders ------------------------------------------------------
m('F1', 'No overtaking', 'circle', 3, 'F3 F2', 'Verbod voor motorvoertuigen om elkaar in te halen',
  'Motor vehicles may not overtake one another.',
  'You may still overtake cyclists and mopeds: they are not motor vehicles.');
m('F2', 'End of no-overtaking zone', 'circle', 2, 'F1 F4 F8', 'Einde verbod voor motorvoertuigen om elkaar in te halen',
  'The overtaking ban for motor vehicles ends here.', 'The end of a ban is no promise it is safe: the normal overtaking rules still apply.');
m('F3', 'No overtaking by lorries', 'circle', 3, 'F1 F4', 'Verbod voor vrachtauto\'s om motorvoertuigen in te halen',
  'Lorries may not overtake other motor vehicles.', 'The ban is on the lorry (red). As a car driver you may overtake the lorry.');
m('F4', 'End of lorry overtaking ban', 'circle', 1, 'F2 F3', 'Einde verbod voor vrachtauto\'s om motorvoertuigen in te halen',
  'The zone where lorries may not overtake ends here.', 'From here lorries may pull out again, so expect them in the left lane.');
m('F5', 'Give way to oncoming traffic', 'circle', 3, 'F6 C5 J29', 'Verbod voor bestuurders door te gaan bij nadering van verkeer uit tegengestelde richting',
  'You may not proceed if traffic is coming from the other direction: it goes first.',
  'The red arrow is your direction: you wait. Round red sign = order, blue square F6 = you have priority.');
m('F6', 'Priority over oncoming traffic', 'square', 3, 'F5 C5', 'Bestuurders uit tegengestelde richting moeten verkeer dat van deze richting nadert voor laten gaan',
  'Oncoming drivers must let you go first at this narrow section.',
  'The white arrow is you, the red one must wait. Still check that the other driver really stops.');
m('F7', 'No U-turns', 'circle', 2, 'D8', 'Keerverbod',
  'U-turns are forbidden.', 'Turning left at a junction is still allowed; only turning back is banned.');
m('F8', 'End of all restrictions', 'circle', 2, 'A2 F9 F2', 'Einde van alle door verkeersborden aangegeven verboden',
  'All prohibitions imposed by earlier traffic signs end here.',
  'General rules remain: the legal speed limit for the road, and the rules on parking and priority, still apply.');
m('F9', 'End of electronic restrictions', 'square', 2, 'F8 A3', 'Einde van alle op een elektronisch signaleringsbord aangegeven verboden en adviezen',
  'All prohibitions and advice shown on electronic panels end here.', 'It cancels the panels only; fixed signs and legal limits still apply.');
m('F10', 'Stop (checkpoint or official)', 'circle', 1, 'B7 C2 C1', 'Stop; in het bord kan worden aangegeven door wie of waarom het wordt toegepast',
  'You must stop. The sign may say to whom it applies and why, for example police or customs.',
  'It is not the B7 junction stop sign. A traffic warden may also use this model as a hand-held stop signal.');

// ---- G: road types -------------------------------------------------------------------------
m('G1', 'Motorway', 'rectangle', 3, 'G3 G2', 'Autosnelweg',
  'Start of a motorway. Only for motor vehicles that can and may drive at least 60 km/h. No stopping on the carriageway, no reversing, no U-turns.',
  'Motorway: at least 60 km/h. Expressway: at least 50 km/h. The vehicle must both be able and be allowed to drive that fast.');
m('G2', 'End of motorway', 'rectangle', 2, 'G1 G4', 'Einde autosnelweg',
  'The motorway ends here; the rules of the next road apply.', 'Reduce speed: the motorway limit and rules no longer apply beyond this sign.');
m('G3', 'Expressway (autoweg)', 'square', 3, 'G1 C6 G4', 'Autoweg',
  'Start of an expressway. Only for motor vehicles that can and may drive at least 50 km/h. The general limit is 100 km/h.',
  'White car on blue = autoweg; the same car in a red ring (C6) is a ban. No stopping, U-turns or reversing here.');
m('G4', 'End of expressway', 'square', 2, 'G3 G2 A5', 'Einde autoweg',
  'The expressway ends here.', 'Without further signs you are then on an ordinary road, 80 km/h outside built-up areas.');
m('G5', 'Home zone (erf)', 'rectangle', 3, 'G6 A1-30zone', 'Erf',
  'Start of a home zone (erf). Drive no faster than 15 km/h; pedestrians may use the full width of the road.',
  'Motor vehicles may only park in spaces marked with a P. The limit is 15 km/h, not 30.');
m('G6', 'End of home zone', 'rectangle', 2, 'G5', 'Einde erf',
  'The home zone ends here.', 'Leaving an erf is often built as an exit: then you give way to all other road users.');
m('G7', 'Footpath', 'circle', 2, 'C16 G8', 'Voetpad',
  'Path for pedestrians.', 'A blue disc with people reserves the path for them; you may not drive or park on it.');
m('G8', 'End of footpath', 'circle', 1, 'G7', 'Einde voetpad',
  'The footpath ends here.', 'The red slash means "end of", not "no pedestrians" (that is C16).');
m('G9', 'Bridle path', 'circle', 1, 'G10', 'Ruiterpad',
  'Path for horse riders, who must use it.', 'Horse riders must use this path. Cars and cyclists do not belong on it.');
m('G10', 'End of bridle path', 'circle', 1, 'G9', 'Einde ruiterpad',
  'The bridle path ends here.', 'Expect horses joining the road or its verge after this point.');
m('G11', 'Compulsory cycle path', 'circle', 3, 'G12a G13 C14', 'Verplicht fietspad',
  'Mandatory cycle path: cyclists must use it.',
  'Riders of ordinary mopeds (yellow plate) may not use it; 25 km/h mopeds (blue plate) follow the bicycle rules unless stated otherwise.');
m('G12', 'End of compulsory cycle path', 'circle', 2, 'G11 G12b', 'Einde verplicht fietspad',
  'The mandatory cycle path ends here.', 'Cyclists join the carriageway after this, so look for them.');
m('G12a', 'Cycle and moped path', 'circle', 3, 'G11 C15', 'Fiets/bromfietspad',
  'Path for cyclists and moped riders, who must use it.',
  'Mopeds belong here, not on the road. On this path the moped limit is 30 km/h in a built-up area and 40 km/h outside.');
m('G12b', 'End of cycle and moped path', 'circle', 1, 'G12a G12', 'Einde fiets/bromfietspad',
  'The cycle and moped path ends here.', 'Cyclists and moped riders move onto the road: allow room for them.');
m('G13', 'Optional cycle path', 'rectangle', 2, 'G11 G14', 'Onverplicht fietspad',
  'Cycle path that cyclists may use but do not have to.',
  'A snorfiets (motor-assisted bicycle) with a combustion engine may use it only with the engine off.');
m('G14', 'End of optional cycle path', 'rectangle', 1, 'G13 H2', 'Einde onverplicht fietspad',
  'The optional cycle path ends here.', 'Do not mistake it for H2: it says "fietspad", not a place name.');

// ---- H: built-up area ----------------------------------------------------------------------
m('H1', 'Start of built-up area', 'rectangle', 3, 'H2', 'Bebouwde kom',
  'Start of a built-up area (with the place name). The built-up rules apply, including 50 km/h for motor vehicles unless signed otherwise.',
  'This blue place-name sign lowers the limit to 50 by itself: no round 50 sign is needed.');
m('H2', 'End of built-up area', 'rectangle', 3, 'H1 G14', 'Einde bebouwde kom',
  'The built-up area ends here; rules for roads outside built-up areas apply.',
  'On an ordinary road the limit becomes 80 km/h, unless a sign or zone says otherwise.');

// Make look-alike links two-way within this file (speed-limit variants excluded, to keep lists short).
for (const [code, m] of Object.entries(META)) {
  for (const c of m.confusedWith) {
    const o = META[c];
    if (o && !/^A1/.test(code) && !o.confusedWith.includes(code)) o.confusedWith = [...o.confusedWith, code];
  }
}
