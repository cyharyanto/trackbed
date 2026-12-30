// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The activity that every line has: a meeting with another train. It sets out from the far end, and the signals and loops keep the two apart.

import { write } from './files.mjs';

const START = [9, 30]; // hours and minutes
const LASTS = [1, 0];
const clock = parts => parts.map(part => String(part).padStart(2, '0')).join(':');

/** The activity as the first screen offers it. Season, weather and difficulty are counted as in Open Rails: summer, clear and easy. */
export const meetingOf = ({ spec: { firstName, lastName } }) => ({
  file: 'meeting',
  name: 'Meet the other train',
  about: `A train leaves ${lastName} as you leave ${firstName}. Pass it at a loop.`,
  briefing: 'Obey the signals. The other train has its own track in each loop.',
  time: clock(START),
  season: 1,
  lasts: clock(LASTS),
  weather: 0,
  difficulty: 0,
});

export function writeMeeting(line, folder) {
  const { id, trains } = line.spec;
  const { name, about, briefing, season, weather, difficulty } = meetingOf(line);
  const start = START[0] * 3600 + START[1] * 60;
  write(
    `${folder}/SERVICES/player.srv`,
    'JINX0v0t______',
    `Service_Definition (\n\tSerial ( 1 )\n\tName ( "player" )\n\tTrain_Config ( "${trains[0]}" )\n\tPathID ( "outbound" )\n\tMaxWheelAcceleration ( 0 )\n\tEfficiency ( 0.9 )\n\tTimeTable (\n\t\tStartingSpeed ( 0 )\n\t\tEndingSpeed ( 0 )\n\t\tStartInWorld ( 0 )\n\t\tEndInWorld ( 0 )\n\t)\n)`,
  );
  write(
    `${folder}/SERVICES/other.srv`,
    'JINX0v0t______',
    `Service_Definition (\n\tSerial ( 1 )\n\tName ( "other" )\n\tTrain_Config ( "${trains[1] ?? trains[0]}" )\n\tPathID ( "return-loops" )\n\tMaxWheelAcceleration ( 0 )\n\tEfficiency ( 0.8 )\n\tTimeTable (\n\t\tStartingSpeed ( 0 )\n\t\tEndingSpeed ( 0 )\n\t\tStartInWorld ( 0 )\n\t\tEndInWorld ( 0 )\n\t)\n)`,
  );
  write(
    `${folder}/TRAFFIC/meeting.trf`,
    'JINX0f0t______',
    `Traffic_Definition ( "meeting"\n\tSerial ( 1 )\n\tService_Definition ( "other" ${start} )\n)`,
  );
  write(
    `${folder}/ACTIVITIES/meeting.act`,
    'JINX0a0t______',
    `Tr_Activity (
	Serial ( 1 )
	Tr_Activity_Header (
		RouteID ( ${id} )
		Name ( "${name}" )
		Description ( "${about}" )
		Briefing ( "${briefing}" )
		CompleteActivity ( 1 )
		Type ( 0 )
		Mode ( 2 )
		StartTime ( ${START.join(' ')} 0 )
		Season ( ${season} )
		Weather ( ${weather} )
		PathID ( "outbound" )
		StartingSpeed ( 0 )
		Duration ( ${LASTS.join(' ')} )
		Difficulty ( ${difficulty} )
		Workers ( 0 )
		FuelWater ( 100 )
		FuelCoal ( 100 )
		FuelDiesel ( 100 )
	)
	Tr_Activity_File (
		Player_Service_Definition ( "player"
			Player_Traffic_Definition ( ${start} )
		)
		NextServiceUID ( 2 )
		NextActivityObjectUID ( 32768 )
		Traffic_Definition ( "meeting"
			Service_Definition ( "other" ${start}
				UiD ( 1 )
			)
		)
	)
)`,
  );
}
