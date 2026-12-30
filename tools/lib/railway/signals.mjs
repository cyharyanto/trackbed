// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One signal with three aspects. Red holds a train, yellow warns of red ahead, green is clear.

const light = (index, colour, height) =>
  `SignalLight ( ${index} "${colour}" Position ( 0 ${height} 0.2 ) Radius ( 0.12 ) )`;
export const signalConfiguration = `LightTextures ( 1
	LightTex ( "light" "light.ace" 0 0 1 1 )
)
LightsTab ( 3
	LightsTabEntry ( "Red" colour ( 255 230 30 20 ) )
	LightsTabEntry ( "Yellow" colour ( 255 240 170 20 ) )
	LightsTabEntry ( "Green" colour ( 255 40 220 120 ) )
)
SignalTypes ( 1
	SignalType ( "TBMain"
		SignalFnType ( NORMAL )
		SignalLightTex ( "light" )
		SignalLights ( 3 ${light(0, 'Red', 3.4)} ${light(1, 'Yellow', 3.7)} ${light(2, 'Green', 4)} )
		SignalDrawStates ( 3
			SignalDrawState ( 0 "Red" DrawLights ( 1 DrawLight ( 0 ) ) )
			SignalDrawState ( 1 "Yellow" DrawLights ( 1 DrawLight ( 1 ) ) )
			SignalDrawState ( 2 "Green" DrawLights ( 1 DrawLight ( 2 ) ) )
		)
		SignalAspects ( 3
			SignalAspect ( STOP "Red" )
			SignalAspect ( APPROACH_1 "Yellow" )
			SignalAspect ( CLEAR_2 "Green" )
		)
		SignalNumClearAhead ( 2 )
	)
)
SignalShapes ( 1
	SignalShape ( "tb_signal.s" "Main signal"
		SignalSubObjs ( 1
			SignalSubObj ( 0 "HEAD1" "Main head" SigSubType ( SIGNAL_HEAD ) SigSubSType ( "TBMain" ) )
		)
	)
)
ScriptFiles ( ScriptFile ( sigscr.dat ) )`;

export const signalScript = `SCRIPT TBMain
	extern float	block_state ();
	extern float	route_set ();
	extern float	next_sig_lr ();
	extern float	def_draw_state ();
	extern float	state;
	extern float	draw_state;
	extern float	enabled;

	if (!enabled || block_state() !=# BLOCK_CLEAR || !route_set() )
	{
		state = SIGASP_STOP;
	}
	else if (next_sig_lr (SIGFN_NORMAL) ==# SIGASP_STOP )
	{
		state = SIGASP_APPROACH_1;
	}
	else
	{
		state = SIGASP_CLEAR_2;
	}
	draw_state = def_draw_state (state);`;
