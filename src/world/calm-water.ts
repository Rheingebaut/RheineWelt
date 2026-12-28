// The look of the small waters and their banks with the switch `calmWater`: shader text that stands in for SHEET_BANK and
// SHEET_LOOK of surfaces.ts, for the same material, so there is no program more. The water is calm and dark and mirrors; it is
// rough only where `vWaterSheet.x` says so (src/water/bank-causes.ts). There is no bright line at the edge: the bank ends in a
// dark wet lip. Mapped water that lies above the level is turf, and stone only at walls, sills, mouths and on steep slopes.

export const CALM_PARS = `
        float bankStone = 1.0;`;

/** In `kitTap`, first of all: dry ground that the map calls water is drawn as the lawn beside it. */
export const CALM_CLASS = 'if ( ci == 8 && bankK > 0.5 && bankStone < 0.5 ) ci = 4;';

/** Instead of SHEET_BANK; the same names come out of it. */
export const CALM_BANK = `
          vec2 bankX = dFdx( vGroundXZ ), bankZ = dFdy( vGroundXZ );
          vec2 overBy = vec2( dFdx( vWaterOver.x ), dFdy( vWaterOver.x ) );
          float lap = 0.0, shoreAway = 100.0, shorePx = 1.0;
          vec2 shoreDir = vec2( 0.0 );
          vec3 bedColour = vec3( 0.0 );
          sheetK = step( 0.5, vWaterSheet.x );
          if ( sheetK > 0.5 ) clsHere = 8.0;
          if ( vWaterOver.x != 0.0 && abs( vWaterOver.x ) < 4.0 ) {
            float det = bankX.x * bankZ.y - bankX.y * bankZ.x;
            vec2 climb = vec2( overBy.x * bankZ.y - overBy.y * bankX.y, overBy.y * bankX.x - overBy.x * bankZ.x ) / ( abs( det ) > 1e-9 ? det : 1e-9 );
            float slope = length( climb );
            shoreDir = climb / max( slope, 0.04 );
            float lapNear = 1.0 - smoothstep( 25.0, 70.0, camDist );
            lap = lapNear * ( 0.004 * sin( dot( vGroundXZ, vec2( 2.3, 1.1 ) ) + uClock * 1.25 + d3.a * 9.0 ) + 0.003 * sin( dot( vGroundXZ, vec2( -2.9, 4.3 ) ) - uClock * 1.9 + d2.a * 7.0 ) );
            float up = vWaterOver.x - lap;
            shoreAway = - up / max( slope, 0.04 );
            shorePx = ( abs( overBy.x ) + abs( overBy.y ) ) / max( slope, 0.04 );
            float s3 = K_SCALE[ 3 ];
            vec3 uvw = vec3( vGroundXZ * s3, K_LAYER[ 3 ] );
            vec3 stone = textureGrad( uKitC, uvw, bankX * s3, bankZ * s3 ).rgb / uKitMean[ int( K_LAYER[ 3 ] + 0.5 ) ];
            vec3 n3 = textureGrad( uKitN, uvw, bankX * s3, bankZ * s3 ).rgb;
            float moss = smoothstep( 0.5, 0.75, d2.a * 0.6 + d3.a * 0.5 + ( d1.a - 0.5 ) * 0.3 * fineK );
            // stone has a reason: a wall, a sill, a mouth (vWaterSheet.w on the ground), or a slope too steep for turf
            bankStone = sheetK > 0.5 ? 0.0 : max( vWaterSheet.w, smoothstep( 0.5, 0.75, vWaterOver.y ) ) + ( d2.a - 0.5 ) * 0.35;
            bankStone *= 1.0 - smoothstep( 0.12, 0.4, up + ( d2.a - 0.5 ) * 0.2 ); // only at the water: higher up turf holds the slope, also below a wall
            bankColour = mix( vec3( 0.15, 0.14, 0.12 ), vec3( 0.07, 0.085, 0.04 ), moss * 0.7 * smoothstep( 0.06, 0.3, up ) ) * mix( vec3( 1.0 ), stone, 0.85 );
            bankColour = mix( c, bankColour, smoothstep( 0.45, 0.55, bankStone ) ); // turf far off: the aerial picture
            bedColour = vec3( 0.034, 0.031, 0.021 ) * mix( vec3( 1.0 ), stone, 0.7 ); // silt
            // the lip the water keeps wet, a hand's breadth up: earth, dark and shining
            bankWet = 1.0 - smoothstep( 0.02, 0.13, up + ( d2.a - 0.5 ) * 0.09 );
            bankRelief = vec3( ( n3.xy * 2.0 - 1.0 ) * vec2( 1.2, -1.2 ), 0.9 );
            if ( sheetK < 0.5 && BANK_HERE ) bankK = smoothstep( -0.004, 0.004, up );
          }`;

/** Instead of SHEET_LOOK. */
export const CALM_LOOK = `
          if ( sheetK < 0.5 && vWaterOver.x > -0.3 && vWaterOver.x < 0.3 && vWaterOver.x != 0.0 ) {
            float lip = bankWet * ( clsHere == 8.0 ? bankK : 1.0 );
            c = mix( c, mix( c * 0.4, bedColour, 0.55 ), lip );
            groundRough = mix( groundRough, 0.45, lip );
          }
          if ( sheetK < 0.5 && clsHere == 8.0 && vWaterOver.x > 0.0 && bankK < 1.0 ) { // just wetted
            c = mix( bedColour, c, bankK );
            groundRough = mix( 0.3, groundRough, bankK );
            groundShine = mix( 0.45, groundShine, bankK );
          }
          if ( sheetK > 0.5 ) {
            float falls = smoothstep( 0.03, 0.2, vWaterOver.y );
            float stir = clamp( max( vWaterSheet.x - 1.0, falls ), 0.0, 1.0 );
            // slow waves, long and low, that drift with the stream: two copies fade into each other
            vec2 drift = vWaterSheet.yz;
            float start2 = texture2D( uDetail, vGroundXZ * 0.0131 ).r * 2.0;
            float b1 = fract( uClock * 0.17 + start2 ), b2 = fract( b1 + 0.5 );
            vec2 wind = uClock * vec2( 0.008, 0.005 );
            vec2 q1 = vGroundXZ - drift * b1 * 4.0, q2 = vGroundXZ - drift * b2 * 4.0 + 13.0;
            vec2 v1 = texture2D( uDetail, q1 * 0.06 + wind ).gb + texture2D( uDetail, q1.yx * 0.15 - wind ).gb - 1.0;
            vec2 v2 = texture2D( uDetail, q2 * 0.06 + wind ).gb + texture2D( uDetail, q2.yx * 0.15 - wind ).gb - 1.0;
            vec2 swell = mix( v1, v2, abs( b1 * 2.0 - 1.0 ) );
            // a breath of wind wanders over it
            float gust = mix( 0.3, 1.0, smoothstep( 0.4, 0.7, texture2D( uDetail, vGroundXZ * 0.013 - uClock * vec2( 0.004, 0.003 ) ).r ) );
            vec2 small2 = texture2D( uDetail, vGroundXZ * 0.47 - drift * uClock * 0.5 + wind * 2.0 ).gb + texture2D( uDetail, vGroundXZ.yx * 0.29 - wind * 3.0 ).gb - 1.0;
            float far2 = 1.0 - smoothstep( 40.0, 220.0, camDist );
            groundSlope = ( swell * 0.022 * gust + small2 * mix( 0.006 * gust, 0.13, stir ) ) * far2;
            // the lapping at the edge: low rings that run up to the bank, seen only as light on them
            float edge2 = ( 1.0 - smoothstep( 0.1, 0.9, shoreAway ) ) * smoothstep( 0.1, 0.025, shorePx );
            groundSlope += shoreDir * 0.03 * edge2 * sin( shoreAway * 19.0 + uClock * 1.1 + d3.a * 8.0 + dot( vGroundXZ, vec2( 0.9, 0.7 ) ) );
            float deep = 1.0 - exp( -3.0 * ( vWaterSheet.w + lap ) );
            float thin = clamp( lap - vWaterOver.x, 0.0, 1.0 );
            vec3 water = mix( vec3( 0.04, 0.041, 0.024 ), vec3( 0.018, 0.024, 0.018 ), deep );
            float bed = exp( - thin * 9.0 ) * ( 1.0 - smoothstep( 0.2, 0.7, vWaterSheet.w ) );
            c = mix( water, bedColour, bed );
            groundRough = 0.07 + 0.08 * smoothstep( 60.0, 300.0, camDist );
            groundShine = mix( 1.0, 0.55, bed );
            // white only where water falls or is stirred, in flecks that drift off
            float flecks2 = texture2D( uDetail, vGroundXZ * 0.9 - drift * uClock * 2.0 ).a * 0.65 + texture2D( uDetail, vGroundXZ * 2.7 - drift * uClock * 2.4 ).a * 0.35;
            float foam2 = clamp( falls * 0.6 * smoothstep( 0.35, 0.6, flecks2 ) + stir * stir * 0.4 * smoothstep( 0.6, 0.72, flecks2 ), 0.0, 0.7 );
            c = mix( c, vec3( 0.36, 0.37, 0.34 ), foam2 );
            groundRough = mix( groundRough, 0.6, foam2 );
            groundShine = mix( groundShine, 0.4, foam2 );
          }`;
