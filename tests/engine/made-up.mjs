// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A folder as somebody might bring it: our own railways, and beside them small files that are made up here, one of each kind that the engine reads for the
// page. Our railways have no shapes, ground, cabs or sound files, so without these nothing would see what the engine makes of such files.

import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GROUND } from './made-up-ground.mjs';

const ROUTE = 'ROUTES\\WattleCreek';
const VEHICLES = 'TRAINS/TRAINSET/TB_BRANCH';

/** Each of these files says of what kind it is in its first line. */
const headed = (kind, text) => `SIMISA@@@@@@@@@@JINX0${kind}t______\r\n${text}`;

/** A sheet of two triangles that hangs from a part that turns and slides. */
const SHAPE = headed(
  's1',
  `shape (
  shape_header ( 00000000 00000000 )
  volumes ( 1 vol_sphere ( vector ( 0 0.5 0 ) 2.1 ) )
  shader_names ( 2 named_shader ( TexDiff ) named_shader ( BlendATexDiff ) )
  texture_filter_names ( 1 named_filter_mode ( MipLinear ) )
  points ( 4 point ( -1.1 0 0.3 ) point ( 1.1 0 0.3 ) point ( 1.1 2.7 0.3 ) point ( -1.1 2.7 0.3 ) )
  uv_points ( 4 uv_point ( 0 1 ) uv_point ( 1 1 ) uv_point ( 1 0 ) uv_point ( 0.1 0 ) )
  normals ( 2 vector ( 0 0 -1 ) vector ( 0.6 0 0.8 ) )
  sort_vectors ( 1 vector ( 0 0 0 ) )
  colours ( 0 )
  matrices ( 2
    matrix MAIN ( 1 0 0 0 1 0 0 0 1 0.2 0.3 0.4 )
    matrix ARM ( 0.8 0.6 0 -0.6 0.8 0 0 0 1 0.7 1.9 -0.1 )
  )
  images ( 2 image ( made-up.ace ) image ( glass.ace ) )
  textures ( 2 texture ( 0 0 0 ff000000 ) texture ( 1 0 0 ff000000 ) )
  light_materials ( 0 )
  light_model_cfgs ( 1 light_model_cfg ( 00000000 uv_ops ( 1 uv_op_copy ( 3 0 ) ) ) )
  vtx_states ( 2 vtx_state ( 00000000 0 -5 0 00000002 ) vtx_state ( 00000000 1 -6 -1 00000002 ) )
  prim_states ( 2
    prim_state plain ( 00000000 0 tex_idxs ( 1 0 ) 0 0 0 0 1 )
    prim_state clear ( 00000000 1 tex_idxs ( 1 1 ) 0.25 1 1 0 1 )
  )
  lod_controls ( 1 lod_control (
    distance_levels_header ( 0 )
    distance_levels ( 1 distance_level (
      distance_level_header ( dlevel_selection ( 1500.5 ) hierarchy ( 2 -1 0 ) )
      sub_objects ( 1 sub_object (
        sub_object_header ( 00000400 -1 -1 000001d2 000001c4
          geometry_info ( 2 0 0 6 0 0 1 0 0 0 geometry_nodes ( 0 ) geometry_node_map ( 2 0 -1 ) )
          subobject_shaders ( 1 0 ) subobject_light_cfgs ( 1 0 ) 0 )
        vertices ( 4
          vertex ( 00000000 0 0 ffffffff ff000000 vertex_uvs ( 1 0 ) )
          vertex ( 00000000 1 0 ffffffff ff000000 vertex_uvs ( 1 1 ) )
          vertex ( 00000000 2 1 ffffffff ff000000 vertex_uvs ( 1 2 ) )
          vertex ( 00000000 3 1 ffffffff ff000000 vertex_uvs ( 0 ) )
        )
        vertex_sets ( 1 vertex_set ( 0 0 4 ) )
        primitives ( 4
          prim_state_idx ( 0 )
          indexed_trilist ( vertex_idxs ( 3 0 1 2 ) normal_idxs ( 1 0 3 ) flags ( 1 00000000 ) )
          prim_state_idx ( 1 )
          indexed_trilist ( vertex_idxs ( 6 0 2 3 1 2 0 ) normal_idxs ( 2 0 3 1 3 ) flags ( 2 00000000 00000000 ) )
        )
      ) )
    ) )
  ) )
  animations ( 1 animation ( 8 30 anim_nodes ( 2
    anim_node MAIN ( controllers ( 0 ) )
    anim_node ARM ( controllers ( 2
      tcb_rot ( 2 slerp_rot ( 0 0.1 0.2 0.3 0.9 ) tcb_key ( 8 0.3 0.2 0.1 0.9 0 0 0 0 0 ) )
      linear_pos ( 2 linear_key ( 0 0.7 1.9 -0.1 ) linear_key ( 8 0.7 2.4 0.3 ) )
    ) )
  ) ) )
)
`,
);

/** One thing of each kind that stands on a tile. */
const WORLD = headed(
  'w0',
  `Tr_Worldfile (
  Tr_Watermark ( 2 )
  Static ( UiD ( 1 ) FileName ( made-up.s ) StaticFlags ( 00200100 ) Position ( 1.5 2.5 3.5 ) QDirection ( 0 0.6 0 0.8 ) )
  Static ( UiD ( 2 ) FileName ( made-up.s ) StaticFlags ( 00000100 ) Position ( -10 2 30 ) Matrix3x3 ( 0.8 0 0.6 0 1 0 -0.6 0 0.8 ) )
  TrackObj ( UiD ( 3 ) SectionIdx ( 1 ) FileName ( track.s ) StaticFlags ( 0 ) Position ( 0 0 0 ) QDirection ( 0 0 0 1 ) )
  Forest ( UiD ( 4 ) TreeTexture ( leaf.ace ) ScaleRange ( 0.7 1.3 ) Area ( 40 25.5 ) Population ( 17 ) TreeSize ( 4.1 9.3 )
    Position ( 5 0 6 ) QDirection ( 0 0 0 1 ) )
  Transfer ( UiD ( 5 ) Width ( 12.5 ) Height ( 7.25 ) FileName ( road.ace ) Position ( 7 0.1 8 ) QDirection ( 0 0 0 1 ) )
  Dyntrack ( UiD ( 6 ) SectionIdx ( 9 ) Position ( 9 0 10 ) QDirection ( 0 0 0 1 ) TrackSections (
    TrackSection ( SectionCurve ( 0 ) 40000 12.3 0 )
    TrackSection ( SectionCurve ( 1 ) 40001 -0.3 120 )
    TrackSection ( SectionCurve ( 0 ) 4294967295 0 0 )
    TrackSection ( SectionCurve ( 1 ) 4294967295 0 0 )
    TrackSection ( SectionCurve ( 0 ) 4294967295 0 0 )
  ) )
  Hazard ( UiD ( 7 ) TrItemId ( 0 1 ) FileName ( deer.haz ) Position ( 11 0 12 ) QDirection ( 0 0 0 1 ) )
  Hazard ( UiD ( 8 ) TrItemId ( 0 2 ) FileName ( missing.haz ) Position ( 13 0 14 ) QDirection ( 0 0 0 1 ) )
)
`,
);

const once = name =>
  `PlayOneShot ( 1 File ( "${name}.wav" -1 ) SelectionMethod ( RandomSelection ) )`;
/** Every kind of trigger and of order that a sound file can have. */
const SOUND = headed(
  't1',
  `Tr_SMS (
  ScalabiltyGroup ( 9 Activation ( CabCam () ) Streams ( 0 ) )
  ScalabiltyGroup ( 5
    Activation ( ExternalCam () Distance ( 512.3 ) ) Deactivation ( CabCam () PassengerCam () Distance ( 600 ) )
    Volume ( 0.77 ) Ignore3D ()
    Streams ( 2
      Stream ( Volume ( 0.61 )
        VolumeCurve ( SpeedControlled CurvePoints ( 2 0 0.1 40 0.9 ) Granularity ( 1 ) )
        FrequencyCurve ( Variable2Controlled CurvePoints ( 2 0 11025 1 22050 ) Granularity ( 0.1 ) )
        Triggers ( 9
          Initial_Trigger ( StartLoop ( 1 File ( "idle.wav" -1 ) SelectionMethod ( SequentialSelection ) ) )
          Variable_Trigger ( Speed_Inc_Past 0.5 ReleaseLoopRelease () )
          Variable_Trigger ( Variable2_Dec_Past 0.3 ReleaseLoopReleaseWithJump () )
          Discrete_Trigger ( 8 StartLoopRelease ( 1 File ( "horn.wav" -1 ) SelectionMethod ( SequentialSelection ) ) )
          Dist_Travelled_Trigger ( Dist_Min_Max ( 80.5 90.5 ) Volume_Min_Max ( 0.8 0.9 ) ${once('creak')} )
          Random_Trigger ( Delay_Min_Max ( 5 15.5 ) Volume_Min_Max ( 0.3 1 ) ${once('bird')} )
          Discrete_Trigger ( 9 EnableTrigger ( 2 ) )
          Discrete_Trigger ( 10 DisableTrigger ( 3 ) )
          Discrete_Trigger ( 11 SetStreamVolume ( 0.35 ) )
        )
      )
      Stream ( Triggers ( 0 ) )
    )
  )
)
`,
);

const SMALL = 'Position ( 10.5 20.25 30 40 ) Graphic ( made-up.ace )';
const COLOURS = `PositiveColour ( 1 ControlColour ( 255 100 33 ) ) NegativeColour ( 1 ControlColour ( 1 2 3 ) )`;
const lever = (type, range) =>
  `Lever ( Type ( ${type} LEVER ) ${SMALL} ScaleRange ( ${range} ) Style ( NONE ) NumFrames ( 5 5 1 )
    NumPositions ( 5 0 1 2 3 4 ) NumValues ( 5 0 0.25 0.5 0.75 1 ) )`;
/** One instrument of each kind, and one for each way to choose the picture of a lever. */
const CAB = headed(
  'h0',
  `Tr_CabViewFile (
  CabViewType ( 1 )
  CabViewFile ( made-up.ace ) CabViewWindow ( 0 0 640 480 ) Position ( -0.7 2.9 6.1 ) Direction ( 11 0.5 0 )
  CabViewControls ( 14
    Dial ( Type ( SPEEDOMETER DIAL ) ${SMALL} ScaleRange ( 0 160 ) ScalePos ( 220 140.5 ) Pivot ( 30.5 ) DirIncrease ( 1 )
      Style ( NEEDLE ) Units ( KM_PER_HOUR ) )
    Gauge ( Type ( MAIN_RES GAUGE ) ${SMALL} ScaleRange ( 0 160 ) Style ( SOLID ) Units ( PSI ) Area ( 0 1 13 88 ) ${COLOURS}
      Orientation ( 1 ) DirIncrease ( 1 ) )
    Digital ( Type ( SPEEDOMETER DIGITAL ) ${SMALL} ScaleRange ( 0 999 ) Style ( NONE ) Units ( KM_PER_HOUR ) Accuracy ( 1 )
      AccuracySwitch ( 10.5 ) LeadingZeros ( 2 ) Justification ( 2 ) ${COLOURS} ORTSAngle ( 12.5 ) )
    DigitalClock ( Type ( CLOCK DIGITAL_CLOCK ) ${SMALL} Style ( 24HOUR ) Accuracy ( 1 ) ControlColour ( 9 99 199 ) )
    Firebox ( Type ( FIREBOX FIREBOX ) ${SMALL} FuelCoal ( coal.ace ) )
    ${lever('THROTTLE', '0 1')}
    ${lever('TRAIN_BRAKE', '0 1')}
    ${lever('ENGINE_BRAKE', '0 1')}
    ${lever('DYNAMIC_BRAKE', '0 1')}
    ${lever('CP_HANDLE', '0 1')}
    ${lever('REGULATOR', '0 1')}
    TwoState ( Type ( HORN TWO_STATE ) ${SMALL} ScaleRange ( 0 1 ) Style ( WHILE_PRESSED ) NumFrames ( 2 2 1 ) )
    TriState ( Type ( DIRECTION TRI_STATE ) ${SMALL} ScaleRange ( 0 2 ) Style ( NONE ) NumFrames ( 3 3 1 ) )
    CabSignalDisplay ( Type ( ASPECT_DISPLAY CAB_SIGNAL_DISPLAY ) ${SMALL} ScaleRange ( 0 7 ) Style ( NONE ) NumFrames ( 8 4 2 ) )
  )
)
`,
);

/** What the two engines gain: a shape, loads, lamps, a seat, a cab and sounds. */
const LOOKS = `FreightAnim ( made-up.s 1 1 ) Sound ( made-up.sms )
  Inside ( PassengerCabinFile ( inside.s ) PassengerCabinHeadPos ( 0.9 2.4 3.1 ) RotationLimit ( 50 270 0 ) StartDirection ( 5.5 90 0 ) )
  Lights ( 2
    Light ( Type ( 0 ) Conditions ( Headlight ( 3 ) Unit ( 2 ) ) Conditions ( TimeOfDay ( 2 ) Coupling ( 1 ) Control ( 2 ) )
      States ( 1 State ( Duration ( 0 ) LightColour ( ffccaa88 ) Position ( 0.7 2.1 11.3 ) Radius ( 0.45 ) Azimuth ( 1.5 1.5 1.5 ) Elevation ( 0 0 0 ) ) ) )
    Light ( Type ( 1 ) Conditions ( Headlight ( 3 ) ) States ( 1 State ( Duration ( 0 ) LightColour ( 80ffffff )
      Position ( 0 2.1 11.3 ) Radius ( 400 ) Angle ( 15.5 ) Azimuth ( 0 0 0 ) Elevation ( -1.5 -1.5 -1.5 ) ) ) )
  )
  ORTSFreightAnims ( WagonEmptyWeight ( 40t )
    FreightAnimStatic ( Shape ( crate.s ) Offset ( 0.1 1.2 -3.4 ) Flip ( 1 ) FreightWeight ( 1t ) )
    FreightAnimContinuous ( IntakePoint ( 0 6 FuelCoal ) Shape ( heap.s ) MaxHeight ( 1.1 ) MinHeight ( 0.3 )
      FreightWeightWhenFull ( 5t ) FullAtStart ( 1 ) )
  )
`;

const ADDED = {
  'GLOBAL/SHAPES/made-up.s': SHAPE,
  [`${ROUTE}/SHAPES/made-up.s`]: SHAPE,
  [`${ROUTE}/WORLD/w-001000+001000.w`]: WORLD,
  [`${ROUTE}/TILES/made-up.t`]: GROUND,
  [`${ROUTE}/deer.haz`]: headed(
    'w0',
    'Tr_Worldfile ( FileName ( deer.s ) Distance ( 30 ) Speed ( 3 ) )\n',
  ),
  [`${ROUTE}/ttype.dat`]: headed('t1', '1\nTrackType ( "Default" "inside.sms" "outside.sms" )\n'),
  ...Object.fromEntries(
    ['made-up', 'inside', 'crate', 'heap'].map(name => [`${VEHICLES}/${name}.s`, SHAPE]),
  ),
  [`${VEHICLES}/SOUND/made-up.sms`]: SOUND,
  [`${VEHICLES}/CABVIEW/made-up.cvf`]: CAB,
};

/** Puts words into both halves of an engine's file: the vehicle, and what drives it. */
function change(folder, name) {
  const file = join(folder, VEHICLES, name);
  const text = readFileSync(file, 'utf16le');
  const changed = text
    .replace(/WagonShape \( none\.s \)/, `WagonShape ( made-up.s )\n${LOOKS}`)
    .replace(/(\nEngine \( "[^"]*")/, '$1\n CabView ( made-up.cvf ) Sound ( made-up.sms cab.sms )');
  if (!changed.includes(LOOKS) || !changed.includes('CabView')) {
    throw new Error(`${file} has not the words that the test wants to change`);
  }
  writeFileSync(file, changed, 'utf16le');
}

/** Makes the folder anew, and gives the names of what is in it for the questions of the page. */
export function makeUp(content, folder) {
  cpSync(content, folder, { recursive: true });
  for (const [name, text] of Object.entries(ADDED)) {
    const file = join(folder, name.replaceAll('\\', '/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text instanceof Buffer ? text : Buffer.from(`\ufeff${text}`, 'utf16le'));
  }
  change(folder, 'tb_nr.eng');
  change(folder, 'tb_steam.eng');
  return {
    shape: 'GLOBAL\\SHAPES\\made-up.s',
    world: `${ROUTE}\\WORLD\\w-001000+001000.w`,
    ground: `${ROUTE}\\TILES\\made-up.t`,
    track: `${ROUTE}\\ttype.dat`,
    sound: `${VEHICLES.replaceAll('/', '\\')}\\SOUND\\made-up.sms`,
  };
}
