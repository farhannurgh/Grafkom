"use strict";

var canvas;
var gl;
var program;

var projectionMatrix;
var modelViewMatrix;

var instanceMatrix;

var modelViewMatrixLoc;
var uColorLoc;
var normalMatrixLoc;
var uLightPositionLoc;
var uLightAmbientLoc;
var uLightDiffuseLoc;
var uLightSpecularLoc;
var uShininessLoc;
var uEnableLightingLoc;
/* TEXTURE FEATURE - Uncomment to enable texture uniform location
var uTextureTypeLoc;
*/

var vertices = [
  vec4(-0.5, -0.5, 0.5, 1.0),
  vec4(-0.5, 0.5, 0.5, 1.0),
  vec4(0.5, 0.5, 0.5, 1.0),
  vec4(0.5, -0.5, 0.5, 1.0),
  vec4(-0.5, -0.5, -0.5, 1.0),
  vec4(-0.5, 0.5, -0.5, 1.0),
  vec4(0.5, 0.5, -0.5, 1.0),
  vec4(0.5, -0.5, -0.5, 1.0),
];

// Cat body part IDs (quadruped structure with segmented legs)
var torsoId = 0;
var headId = 1;
// Head pitch separate control
var headPitchId = 12;

// Tail - segmented (base + mid + tip)
var tailBaseId = 10;
var tailMidId = 11;
var tailTipId = 13; // Using 13 since 12 is used by headPitchId

// Front legs - segmented (upper + lower)
var frontLeftUpperLegId = 2;
var frontLeftLowerLegId = 3;
var frontRightUpperLegId = 4;
var frontRightLowerLegId = 5;

// Back legs - segmented (upper + lower)
var backLeftUpperLegId = 6;
var backLeftLowerLegId = 7;
var backRightUpperLegId = 8;
var backRightLowerLegId = 9;

// Musang (Asian Palm Civet) proportions
var bodyLength = 12.0; // Z-axis: longer body for musang
var bodyHeight = 3.0; // Y-axis: lower profile than cat
var bodyWidth = 2.8; // X-axis: slightly wider for musang build

var headWidth = 2.6; // X: narrower head than cat
var headHeight = 2.3; // Y: slightly lower profile
var headDepth = 3.8; // Z: longer face/muzzle for musang

var legWidth = 1.4; // Slightly thicker than original but thinner than 1.8
var upperLegHeight = 2.0; // Upper leg segment (diperpanjang)
var lowerLegHeight = 1.5; // Lower leg segment (diperpanjang)

var tailBaseLength = 3.5; // First segment - vertical base
var tailMidLength = 3.0; // Middle segment
var tailTipLength = 2.5; // Final tip segment - continues upward
// Increased tail thickness so the tail looks "gemuk" (fatter)
var tailThickness = 1.2; // Was 0.6

var earHeight = 0.8;
var earWidth = 0.5;
var earDepth = 1.0;

var earHeight = 0.8; // Small pointed ears
var earWidth = 0.5; // Ear base
var earDepth = 1.0; // Ear depth (triangular)

var numNodes = 14; // Updated for 3-segment tail (added tailMidId)
var numAngles = 13;
var angle = 0;

// Default pose: set tail base nearly vertical and tip slightly curved down
// theta indices mapping updated to include head pitch and tail tip
// theta[0] = torso rotation (slider0)
// theta[1] = head yaw (Left/Right) (slider1)
// theta[2] = front left upper leg (slider2)
// theta[3] = front left lower leg (slider3)
// theta[4] = front right upper leg (slider4)
// theta[5] = front right lower leg (slider5)
// theta[6] = back left upper leg (slider6)
// theta[7] = back left lower leg (slider7)
// theta[8] = back right upper leg (slider8)
// theta[9] = back right lower leg (slider9)
// theta[10] = tail base (slider10)
// theta[11] = tail mid (slider11)
// theta[12] = head pitch (Up/Down) (slider12)
// theta[13] = tail tip (slider13)
var theta = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 75, -20, 0, -10];

// Animation state
var isAnimating = false;
var animSpeed = 1.0; // multiplier
var lastTime = null;

// Walking parameters (degrees)
var walkFreq = 2.0; // cycles per second (base)
var upperAmp = 30.0; // upper leg amplitude
var lowerAmp = 50.0; // lower leg amplitude (bending)
var tailBaseAmp = 10.0; // tail bob amplitude
var tailTipAmp = 15.0; // tail tip curve amplitude
var headYawAmp = 15.0; // head left-right
var headPitchAmp = 8.0; // head up-down

// Camera zoom control
var zoomLevel = 1.0;

// theta indices mapping (for cat quadruped with segmented legs and tail):
// theta[0] = torso rotation (slider0)
// theta[1] = head rotation (slider1)
// theta[2] = front left upper leg (slider2)
// theta[3] = front left lower leg (slider3)
// theta[4] = front right upper leg (slider4)
// theta[5] = front right lower leg (slider5)
// theta[6] = back left upper leg (slider6)
// theta[7] = back left lower leg (slider7)
// theta[8] = back right upper leg (slider8)
// theta[9] = back right lower leg (slider9)
// theta[10] = tail base (slider10)
// theta[11] = tail tip (slider11)
// theta[9] = back right lower leg (slider9)
// theta[10] = tail curve (slider10)

var numVertices = 24;

var stack = [];

var figure = [];

for (var i = 0; i < numNodes; i++)
  figure[i] = createNode(null, null, null, null);

var vBuffer;
var modelViewLoc;

var pointsArray = [];
var normalsArray = [];

init();

//-------------------------------------------

function scale4(a, b, c) {
  var result = mat4();
  result[0] = a;
  result[5] = b;
  result[10] = c;
  return result;
}

//--------------------------------------------

function createNode(transform, render, sibling, child) {
  var node = {
    transform: transform,
    render: render,
    sibling: sibling,
    child: child,
  };
  return node;
}

function initNodes(Id) {
  var m = mat4();

  switch (Id) {
    case torsoId:
      m = rotate(theta[torsoId], vec3(0, 1, 0));
      figure[torsoId] = createNode(m, torso, null, headId);
      break;

    case headId:
      // Position head at front of body (Minecraft style - front is +Z direction)
      m = translate(0.0, bodyHeight * 0.2, bodyLength * 0.5 + headDepth * 0.5);
      // Apply yaw (left/right) then pitch (up/down). Pitch is applied after yaw
      // so it rotates around the head's local X axis.
      m = mult(m, rotate(theta[headId], vec3(0, 1, 0)));
      m = mult(m, rotate(theta[headPitchId], vec3(1, 0, 0)));
      figure[headId] = createNode(m, head, frontLeftUpperLegId, null);
      break;

    // Front Left Leg (segmented: upper -> lower)
    case frontLeftUpperLegId:
      // Position at bottom of body, upper leg origin at top
      m = translate(-bodyWidth * 0.35, -bodyHeight * 0.5, bodyLength * 0.25);
      m = mult(m, rotate(theta[frontLeftUpperLegId], vec3(1, 0, 0)));
      figure[frontLeftUpperLegId] = createNode(
        m,
        frontLeftUpperLeg,
        frontRightUpperLegId,
        frontLeftLowerLegId
      );
      break;

    case frontLeftLowerLegId:
      // Lower leg starts at bottom of upper leg (child of upper leg)
      m = translate(0.0, -upperLegHeight, 0.0);
      m = mult(m, rotate(theta[frontLeftLowerLegId], vec3(1, 0, 0)));
      figure[frontLeftLowerLegId] = createNode(
        m,
        frontLeftLowerLeg,
        null,
        null
      );
      break;

    // Front Right Leg (segmented: upper -> lower)
    case frontRightUpperLegId:
      m = translate(bodyWidth * 0.35, -bodyHeight * 0.5, bodyLength * 0.25);
      m = mult(m, rotate(theta[frontRightUpperLegId], vec3(1, 0, 0)));
      figure[frontRightUpperLegId] = createNode(
        m,
        frontRightUpperLeg,
        backLeftUpperLegId,
        frontRightLowerLegId
      );
      break;

    case frontRightLowerLegId:
      m = translate(0.0, -upperLegHeight, 0.0);
      m = mult(m, rotate(theta[frontRightLowerLegId], vec3(1, 0, 0)));
      figure[frontRightLowerLegId] = createNode(
        m,
        frontRightLowerLeg,
        null,
        null
      );
      break;

    // Back Left Leg (segmented: upper -> lower)
    case backLeftUpperLegId:
      m = translate(-bodyWidth * 0.35, -bodyHeight * 0.5, -bodyLength * 0.25);
      m = mult(m, rotate(theta[backLeftUpperLegId], vec3(1, 0, 0)));
      figure[backLeftUpperLegId] = createNode(
        m,
        backLeftUpperLeg,
        backRightUpperLegId,
        backLeftLowerLegId
      );
      break;

    case backLeftLowerLegId:
      m = translate(0.0, -upperLegHeight, 0.0);
      m = mult(m, rotate(theta[backLeftLowerLegId], vec3(1, 0, 0)));
      figure[backLeftLowerLegId] = createNode(m, backLeftLowerLeg, null, null);
      break;

    // Back Right Leg (segmented: upper -> lower)
    case backRightUpperLegId:
      m = translate(bodyWidth * 0.35, -bodyHeight * 0.5, -bodyLength * 0.25);
      m = mult(m, rotate(theta[backRightUpperLegId], vec3(1, 0, 0)));
      figure[backRightUpperLegId] = createNode(
        m,
        backRightUpperLeg,
        tailBaseId,
        backRightLowerLegId
      );
      break;

    case backRightLowerLegId:
      m = translate(0.0, -upperLegHeight, 0.0);
      m = mult(m, rotate(theta[backRightLowerLegId], vec3(1, 0, 0)));
      figure[backRightLowerLegId] = createNode(
        m,
        backRightLowerLeg,
        null,
        null
      );
      break;

    // Tail (segmented: base -> tip)
    case tailBaseId:
      // Tail base - positioned at BACK-TOP of body
      // Rotasi negatif = ekor ke atas (keluar), positif = ke bawah (masuk body)
      m = translate(0.0, bodyHeight * 0.3, -bodyLength * 0.5);
      m = mult(m, rotate(-theta[tailBaseId], vec3(1, 0, 0))); // Negasi untuk inverse rotasi
      figure[tailBaseId] = createNode(m, tailBase, null, tailMidId);
      break;

    case tailMidId:
      // Middle segment starts at end of base
      m = translate(0.0, -tailBaseLength, 0.0);
      m = mult(m, rotate(theta[tailMidId], vec3(1, 0, 0)));
      figure[tailMidId] = createNode(m, tailMid, null, tailTipId);
      break;

    case tailTipId:
      // Final tip segment
      m = translate(0.0, -tailMidLength, 0.0);
      m = mult(m, rotate(theta[tailTipId], vec3(1, 0, 0)));
      figure[tailTipId] = createNode(m, tailTip, null, null);
      break;
  }
}

function traverse(Id) {
  if (Id == null) return;
  stack.push(modelViewMatrix);
  modelViewMatrix = mult(modelViewMatrix, figure[Id].transform);
  figure[Id].render();
  if (figure[Id].child != null) traverse(figure[Id].child);
  modelViewMatrix = stack.pop();
  if (figure[Id].sibling != null) traverse(figure[Id].sibling);
}

function torso() {
  // Main body - elongated in Z-axis (depth) like Minecraft cat
  // Body orientation: narrow width (X), low height (Y), long depth (Z)
  instanceMatrix = mult(modelViewMatrix, translate(0.0, 0.0, 0.0));
  instanceMatrix = mult(
    instanceMatrix,
    scale(bodyWidth, bodyHeight, bodyLength)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  // body color (dark grayish brown for musang)
  gl.uniform4fv(uColorLoc, [0.3, 0.28, 0.25, 1.0]);
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

// Tail segmented - Base, Middle and Tip
function tailBase() {
  // BASE SEGMENT
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -tailBaseLength * 0.5, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(tailThickness, tailBaseLength, tailThickness)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.3, 0.28, 0.25, 1.0]); // Musang color
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function tailMid() {
  // MIDDLE SEGMENT
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -tailMidLength * 0.5, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(tailThickness * 0.95, tailMidLength, tailThickness * 0.95)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.3, 0.28, 0.25, 1.0]); // Musang color
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function tailTip() {
  // TIP SEGMENT - Slightly thinner
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -tailTipLength * 0.5, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(tailThickness * 0.9, tailTipLength, tailThickness * 0.9)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.75, 0.5, 0.3, 1.0]); // Darker orange/brown
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function head() {
  // Head - slightly cubic (Minecraft style)
  // Width (X), Height (Y), Depth/Front (Z)
  instanceMatrix = mult(modelViewMatrix, translate(0.0, 0.0, 0.0));
  instanceMatrix = mult(
    instanceMatrix,
    scale(headWidth, headHeight, headDepth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  // head color (slightly lighter than body for musang)
  gl.uniform4fv(uColorLoc, [0.35, 0.32, 0.29, 1.0]);
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  // Ears - two small triangular-like cubes on top of the head (Minecraft style)
  var leftEar = mult(
    modelViewMatrix,
    translate(-headWidth * 0.3, headHeight * 0.7, 0.0)
  );
  leftEar = mult(leftEar, scale(earWidth, earHeight, earDepth));
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(leftEar));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(normalMatrixLoc, false, flatten(normalMatrix(leftEar)));
  // ear color (orange - calico)
  gl.uniform4fv(uColorLoc, [0.85, 0.5, 0.3, 1.0]);
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  // Musang muzzle - shorter and more compact
  var muzzle = mult(
    modelViewMatrix,
    translate(0.0, -headHeight * 0.2, headDepth * 0.65)
  );
  // Shorter and slightly wider muzzle
  muzzle = mult(
    muzzle,
    scale(headWidth * 0.55, headHeight * 0.4, headDepth * 0.45)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(muzzle));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(normalMatrixLoc, false, flatten(normalMatrix(muzzle)));
  // Use the same base head color for continuity
  gl.uniform4fv(uColorLoc, [0.95, 0.85, 0.75, 1.0]);
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  var rightEar = mult(
    modelViewMatrix,
    translate(headWidth * 0.3, headHeight * 0.7, 0.0)
  );
  rightEar = mult(rightEar, scale(earWidth, earHeight, earDepth));
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(rightEar));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(rightEar))
    );
  gl.uniform4fv(uColorLoc, [0.85, 0.5, 0.3, 1.0]);
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  // Eyes - two small dark cubes (Minecraft style - placed on front face)
  var leftEye = mult(
    modelViewMatrix,
    translate(-headWidth * 0.15, headHeight * 0.2, headDepth * 0.52)
  );
  leftEye = mult(
    leftEye,
    scale(headWidth * 0.12, headHeight * 0.15, headDepth * 0.05)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(leftEye));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(normalMatrixLoc, false, flatten(normalMatrix(leftEye)));
  gl.uniform4fv(uColorLoc, [0.9, 0.6, 0.0, 1.0]); // amber/orange musang eyes
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  var rightEye = mult(
    modelViewMatrix,
    translate(headWidth * 0.15, headHeight * 0.2, headDepth * 0.52)
  );
  rightEye = mult(
    rightEye,
    scale(headWidth * 0.12, headHeight * 0.15, headDepth * 0.05)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(rightEye));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(rightEye))
    );
  gl.uniform4fv(uColorLoc, [0.0, 0.8, 0.3, 1.0]); // green cat eyes
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);

  // Removed pink nose/tongue section to match musang appearance
}

// Segmented legs for the cat (upper and lower parts)
// Front Left Leg
function frontLeftUpperLeg() {
  // Upper leg - centered vertically, extends downward
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * upperLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, upperLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.3, 0.3, 0.3, 1.0]); // dark gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function frontLeftLowerLeg() {
  // Lower leg - starts from bottom of upper leg, extends downward
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * lowerLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, lowerLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.25, 0.25, 0.25, 1.0]); // darker gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

// Front Right Leg
function frontRightUpperLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * upperLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, upperLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.3, 0.3, 0.3, 1.0]); // dark gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function frontRightLowerLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * lowerLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, lowerLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.25, 0.25, 0.25, 1.0]); // darker gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

// Back Left Leg
function backLeftUpperLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * upperLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, upperLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.28, 0.28, 0.28, 1.0]); // medium gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function backLeftLowerLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * lowerLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, lowerLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.23, 0.23, 0.23, 1.0]); // darker gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

// Back Right Leg
function backRightUpperLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * upperLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, upperLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.28, 0.28, 0.28, 1.0]); // medium gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function backRightLowerLeg() {
  instanceMatrix = mult(
    modelViewMatrix,
    translate(0.0, -0.5 * lowerLegHeight, 0.0)
  );
  instanceMatrix = mult(
    instanceMatrix,
    scale(legWidth, lowerLegHeight, legWidth)
  );
  gl.uniformMatrix4fv(modelViewMatrixLoc, false, flatten(instanceMatrix));
  if (normalMatrixLoc)
    gl.uniformMatrix3fv(
      normalMatrixLoc,
      false,
      flatten(normalMatrix(instanceMatrix))
    );
  gl.uniform4fv(uColorLoc, [0.23, 0.23, 0.23, 1.0]); // darker gray
  for (var i = 0; i < 6; i++) gl.drawArrays(gl.TRIANGLE_FAN, 4 * i, 4);
}

function quad(a, b, c, d) {
  var va = vertices[a];
  var vb = vertices[b];
  var vc = vertices[c];
  var vd = vertices[d];

  // push vertex positions (vec4)
  pointsArray.push(va);
  pointsArray.push(vb);
  pointsArray.push(vc);
  pointsArray.push(vd);

  // compute face normal using first three vertices (axis-aligned cube so this is robust)
  var ux = vb[0] - va[0];
  var uy = vb[1] - va[1];
  var uz = vb[2] - va[2];

  var vx = vc[0] - vb[0];
  var vy = vc[1] - vb[1];
  var vz = vc[2] - vb[2];

  var nx = uy * vz - uz * vy;
  var ny = uz * vx - ux * vz;
  var nz = ux * vy - uy * vx;
  var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (len > 0.00001) {
    nx /= len;
    ny /= len;
    nz /= len;
  } else {
    nx = 0.0;
    ny = 0.0;
    nz = 1.0;
  }

  // push same normal for the four vertices of the face
  normalsArray.push(vec3(nx, ny, nz));
  normalsArray.push(vec3(nx, ny, nz));
  normalsArray.push(vec3(nx, ny, nz));
  normalsArray.push(vec3(nx, ny, nz));
}

function cube() {
  quad(1, 0, 3, 2);
  quad(2, 3, 7, 6);
  quad(3, 0, 4, 7);
  quad(6, 5, 1, 2);
  quad(4, 5, 6, 7);
  quad(5, 4, 0, 1);
}

function init() {
  canvas = document.getElementById("gl-canvas");

  gl = canvas.getContext("webgl2");
  if (!gl) {
    alert("WebGL 2.0 isn't available");
  }

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(1.0, 1.0, 1.0, 1.0);

  //
  //  Load shaders and initialize attribute buffers
  //
  program = initShaders(gl, "vertex-shader", "fragment-shader");

  gl.useProgram(program);

  // enable depth testing so parts occlude correctly
  gl.enable(gl.DEPTH_TEST);

  instanceMatrix = mat4();

  projectionMatrix = ortho(-15.0, 15.0, -12.0, 12.0, -15.0, 15.0);
  modelViewMatrix = mat4();

  gl.uniformMatrix4fv(
    gl.getUniformLocation(program, "modelViewMatrix"),
    false,
    flatten(modelViewMatrix)
  );
  gl.uniformMatrix4fv(
    gl.getUniformLocation(program, "projectionMatrix"),
    false,
    flatten(projectionMatrix)
  );

  modelViewMatrixLoc = gl.getUniformLocation(program, "modelViewMatrix");
  uColorLoc = gl.getUniformLocation(program, "uColor");
  normalMatrixLoc = gl.getUniformLocation(program, "normalMatrix");
  uLightPositionLoc = gl.getUniformLocation(program, "uLightPosition");
  uLightAmbientLoc = gl.getUniformLocation(program, "uLightAmbient");
  uLightDiffuseLoc = gl.getUniformLocation(program, "uLightDiffuse");
  uLightSpecularLoc = gl.getUniformLocation(program, "uLightSpecular");
  uShininessLoc = gl.getUniformLocation(program, "uShininess");
  uEnableLightingLoc = gl.getUniformLocation(program, "uEnableLighting");
  /* TEXTURE FEATURE - Uncomment to enable texture uniform location
  uTextureTypeLoc = gl.getUniformLocation(program, "uTextureType");
  */

  cube();

  vBuffer = gl.createBuffer();

  gl.bindBuffer(gl.ARRAY_BUFFER, vBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, flatten(pointsArray), gl.STATIC_DRAW);

  var positionLoc = gl.getAttribLocation(program, "aPosition");
  gl.vertexAttribPointer(positionLoc, 4, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(positionLoc);

  // Create and bind normal buffer
  var nBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, flatten(normalsArray), gl.STATIC_DRAW);
  var normalLoc = gl.getAttribLocation(program, "aNormal");
  if (normalLoc >= 0) {
    gl.vertexAttribPointer(normalLoc, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(normalLoc);
  }

  // Set default lighting (eye-space light position)
  if (uLightPositionLoc) gl.uniform3fv(uLightPositionLoc, [10.0, 10.0, 10.0]);
  if (uLightAmbientLoc) gl.uniform3fv(uLightAmbientLoc, [0.18, 0.18, 0.18]);
  if (uLightDiffuseLoc) gl.uniform3fv(uLightDiffuseLoc, [0.95, 0.95, 0.95]);
  if (uLightSpecularLoc) gl.uniform3fv(uLightSpecularLoc, [0.8, 0.8, 0.8]);
  if (uShininessLoc) gl.uniform1f(uShininessLoc, 40.0);
  if (uEnableLightingLoc) gl.uniform1f(uEnableLightingLoc, 1.0);
  /* TEXTURE FEATURE - Uncomment to enable texture initialization
  if (uTextureTypeLoc) gl.uniform1i(uTextureTypeLoc, 0);
  */

  document.getElementById("slider0").onchange = function (event) {
    theta[torsoId] = event.target.value;
    initNodes(torsoId);
  };
  document.getElementById("slider1").onchange = function (event) {
    theta[headId] = event.target.value;
    initNodes(headId);
  };

  // Head pitch (Up/Down)
  document.getElementById("slider12").onchange = function (event) {
    theta[headPitchId] = event.target.value;
    // Re-init head so both yaw and pitch take effect together
    initNodes(headId);
  };

  // Front Left Leg
  document.getElementById("slider2").onchange = function (event) {
    theta[frontLeftUpperLegId] = event.target.value;
    initNodes(frontLeftUpperLegId);
  };
  document.getElementById("slider3").onchange = function (event) {
    theta[frontLeftLowerLegId] = event.target.value;
    initNodes(frontLeftLowerLegId);
  };

  // Front Right Leg
  document.getElementById("slider4").onchange = function (event) {
    theta[frontRightUpperLegId] = event.target.value;
    initNodes(frontRightUpperLegId);
  };
  document.getElementById("slider5").onchange = function (event) {
    theta[frontRightLowerLegId] = event.target.value;
    initNodes(frontRightLowerLegId);
  };

  // Back Left Leg
  document.getElementById("slider6").onchange = function (event) {
    theta[backLeftUpperLegId] = event.target.value;
    initNodes(backLeftUpperLegId);
  };
  document.getElementById("slider7").onchange = function (event) {
    theta[backLeftLowerLegId] = event.target.value;
    initNodes(backLeftLowerLegId);
  };

  // Back Right Leg
  document.getElementById("slider8").onchange = function (event) {
    theta[backRightUpperLegId] = event.target.value;
    initNodes(backRightUpperLegId);
  };
  document.getElementById("slider9").onchange = function (event) {
    theta[backRightLowerLegId] = event.target.value;
    initNodes(backRightLowerLegId);
  };

  // Tail - segmented
  document.getElementById("slider10").onchange = function (event) {
    theta[tailBaseId] = event.target.value;
    initNodes(tailBaseId);
  };
  document.getElementById("slider11").onchange = function (event) {
    theta[tailTipId] = event.target.value;
    initNodes(tailTipId);
  };

  // Update slider value displays (real-time feedback)
  document.getElementById("slider0").oninput = function (event) {
    document.getElementById("val0").textContent = event.target.value + "°";
  };
  document.getElementById("slider1").oninput = function (event) {
    document.getElementById("val1").textContent = event.target.value + "°";
  };
  document.getElementById("slider2").oninput = function (event) {
    document.getElementById("val2").textContent = event.target.value + "°";
  };
  document.getElementById("slider3").oninput = function (event) {
    document.getElementById("val3").textContent = event.target.value + "°";
  };
  document.getElementById("slider4").oninput = function (event) {
    document.getElementById("val4").textContent = event.target.value + "°";
  };
  document.getElementById("slider5").oninput = function (event) {
    document.getElementById("val5").textContent = event.target.value + "°";
  };
  document.getElementById("slider6").oninput = function (event) {
    document.getElementById("val6").textContent = event.target.value + "°";
  };
  document.getElementById("slider7").oninput = function (event) {
    document.getElementById("val7").textContent = event.target.value + "°";
  };
  document.getElementById("slider8").oninput = function (event) {
    document.getElementById("val8").textContent = event.target.value + "°";
  };
  document.getElementById("slider9").oninput = function (event) {
    document.getElementById("val9").textContent = event.target.value + "°";
  };
  document.getElementById("slider10").oninput = function (event) {
    document.getElementById("val10").textContent = event.target.value + "°";
  };
  document.getElementById("slider11").oninput = function (event) {
    document.getElementById("val11").textContent = event.target.value + "°";
  };
  document.getElementById("slider12").oninput = function (event) {
    document.getElementById("val12").textContent = event.target.value + "°";
  };

  // Zoom slider control
  document.getElementById("zoomSlider").oninput = function (event) {
    zoomLevel = parseFloat(event.target.value);
    document.getElementById("zoomValue").textContent =
      zoomLevel.toFixed(1) + "x";
  };

  // Animation Play/Pause button
  var animBtn = document.getElementById("animBtn");
  if (animBtn) {
    animBtn.onclick = function () {
      isAnimating = !isAnimating;
      animBtn.textContent = isAnimating ? "Pause" : "Play";
      // reset time so animation doesn't jump
      lastTime = performance.now();
    };
  }

  // Animation speed slider
  var animSpeedSlider = document.getElementById("animSpeed");
  if (animSpeedSlider) {
    animSpeedSlider.oninput = function (event) {
      animSpeed = parseFloat(event.target.value);
      var el = document.getElementById("animSpeedVal");
      if (el) el.textContent = animSpeed.toFixed(1) + "x";
    };
  }

  // Lighting toggle UI (checkbox in index.html)
  try {
    var lightToggle = document.getElementById("lightingToggle");
    if (lightToggle && uEnableLightingLoc) {
      // ensure checkbox reflects default (on)
      lightToggle.checked = true;
      lightToggle.onchange = function (event) {
        var on = event.target.checked ? 1.0 : 0.0;
        gl.uniform1f(uEnableLightingLoc, on);
      };
    }
  } catch (e) {
    // ignore DOM errors
  }

  /* TEXTURE FEATURE - Uncomment to enable texture controls
  // Texture selection UI (checkboxes with exclusive behavior)
  try {
    var textureCheckboxes = document.querySelectorAll('.texture-checkbox');
    if (textureCheckboxes.length > 0 && uTextureTypeLoc) {
      textureCheckboxes.forEach(function(checkbox) {
        checkbox.addEventListener('change', function(event) {
          if (event.target.checked) {
            // Uncheck all other texture checkboxes
            textureCheckboxes.forEach(function(cb) {
              if (cb !== event.target) {
                cb.checked = false;
              }
            });
            
            // Apply the selected texture
            var textureType = 0;
            switch(event.target.dataset.texture) {
              case "checkered": textureType = 1; break;
              case "stripes": textureType = 2; break;
              case "dots": textureType = 3; break;
            }
            gl.uniform1i(uTextureTypeLoc, textureType);
          } else {
            // If unchecked, set to no texture
            gl.uniform1i(uTextureTypeLoc, 0);
          }
        });
      });
    }
  } catch (e) {
    // ignore DOM errors
  }
  */

  for (i = 0; i < numNodes; i++) initNodes(i);

  // Ensure slider displays match initial theta defaults (tail defaults)
  try {
    var el10 = document.getElementById("val10");
    if (el10) el10.textContent = theta[10] + "°";
    var el11 = document.getElementById("val11");
    if (el11) el11.textContent = theta[11] + "°";
    var el12 = document.getElementById("val12");
    if (el12) el12.textContent = theta[12] + "°";
    var s10 = document.getElementById("slider10");
    if (s10) s10.value = theta[10];
    var s11 = document.getElementById("slider11");
    if (s11) s11.value = theta[11];
    var s12 = document.getElementById("slider12");
    if (s12) s12.value = theta[12];
  } catch (e) {
    // ignore if DOM not available
  }

  render();
}

function render() {
  // advance animation state (if active) so theta[] is updated before rendering
  updateAnimationFrame();

  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // Update projection matrix based on zoom level
  var zoomBoundsX = 15.0 / zoomLevel;
  var zoomBoundsY = 12.0 / zoomLevel;
  projectionMatrix = ortho(
    -zoomBoundsX,
    zoomBoundsX,
    -zoomBoundsY,
    zoomBoundsY,
    -15.0,
    15.0
  );
  gl.uniformMatrix4fv(
    gl.getUniformLocation(program, "projectionMatrix"),
    false,
    flatten(projectionMatrix)
  );

  // Fixed 3D perspective view
  modelViewMatrix = mat4();
  modelViewMatrix = mult(modelViewMatrix, translate(0.0, 0.5, 0.0));
  modelViewMatrix = mult(modelViewMatrix, rotate(-20, vec3(1, 0, 0)));
  modelViewMatrix = mult(modelViewMatrix, rotate(30, vec3(0, 1, 0)));

  traverse(torsoId);
  requestAnimationFrame(render);
}

// Animation helper: clamp value to [min, max]
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Note: animation updates theta[] directly each frame when isAnimating==true
// We update the transforms for affected nodes and sync the sliders/display values.
function updateAnimationFrame() {
  if (!isAnimating) return;

  var now = performance.now();
  if (!lastTime) lastTime = now;
  // time in seconds
  var t = now / 1000.0;
  var omega = 2.0 * Math.PI * walkFreq * animSpeed;

  // phase offsets (front-left & back-right in phase, front-right & back-left opposite)
  var phaseFL = 0.0;
  var phaseBR = 0.0;
  var phaseFR = Math.PI;
  var phaseBL = Math.PI;

  // Upper leg swing
  var upFL = upperAmp * Math.sin(omega * t + phaseFL);
  var upFR = upperAmp * Math.sin(omega * t + phaseFR);
  var upBL = upperAmp * Math.sin(omega * t + phaseBL);
  var upBR = upperAmp * Math.sin(omega * t + phaseBR);

  // Lower leg bends (negative values) - use absolute of sine to ensure bending magnitude
  var lowFL = -Math.abs(lowerAmp * Math.sin(omega * t + phaseFL));
  var lowFR = -Math.abs(lowerAmp * Math.sin(omega * t + phaseFR));
  var lowBL = -Math.abs(lowerAmp * Math.sin(omega * t + phaseBL));
  var lowBR = -Math.abs(lowerAmp * Math.sin(omega * t + phaseBR));

  // Apply to theta (clamp to slider ranges)
  theta[frontLeftUpperLegId] = clamp(upFL, -45, 45);
  theta[frontRightUpperLegId] = clamp(upFR, -45, 45);
  theta[backLeftUpperLegId] = clamp(upBL, -45, 45);
  theta[backRightUpperLegId] = clamp(upBR, -45, 45);

  theta[frontLeftLowerLegId] = clamp(lowFL, -120, 0);
  theta[frontRightLowerLegId] = clamp(lowFR, -120, 0);
  theta[backLeftLowerLegId] = clamp(lowBL, -120, 0);
  theta[backRightLowerLegId] = clamp(lowBR, -120, 0);

  // Tail: oscillate around defaults (defaults: base 75, tip -20)
  theta[tailBaseId] = 75 + tailBaseAmp * Math.sin(omega * t * 0.5);
  theta[tailTipId] = -20 + tailTipAmp * Math.sin(omega * t * 0.8 + 0.5);

  // Head small look-around and nod
  theta[headId] = clamp(headYawAmp * Math.sin(omega * t * 0.5), -90, 90);
  theta[headPitchId] = clamp(
    headPitchAmp * Math.sin(omega * t * 0.35),
    -45,
    45
  );

  // Re-init transforms for the affected nodes
  var affected = [
    frontLeftUpperLegId,
    frontLeftLowerLegId,
    frontRightUpperLegId,
    frontRightLowerLegId,
    backLeftUpperLegId,
    backLeftLowerLegId,
    backRightUpperLegId,
    backRightLowerLegId,
    tailBaseId,
    tailTipId,
    headId,
  ];
  for (var i = 0; i < affected.length; i++) initNodes(affected[i]);

  // Sync slider positions and value displays so UI reflects animated pose
  try {
    function setSlider(id, val) {
      var s = document.getElementById(id);
      if (s) s.value = Math.round(val);
    }
    function setVal(id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = Math.round(val) + "°";
    }

    setSlider("slider2", theta[frontLeftUpperLegId]);
    setVal("val2", theta[frontLeftUpperLegId]);
    setSlider("slider3", theta[frontLeftLowerLegId]);
    setVal("val3", theta[frontLeftLowerLegId]);

    setSlider("slider4", theta[frontRightUpperLegId]);
    setVal("val4", theta[frontRightUpperLegId]);
    setSlider("slider5", theta[frontRightLowerLegId]);
    setVal("val5", theta[frontRightLowerLegId]);

    setSlider("slider6", theta[backLeftUpperLegId]);
    setVal("val6", theta[backLeftUpperLegId]);
    setSlider("slider7", theta[backLeftLowerLegId]);
    setVal("val7", theta[backLeftLowerLegId]);

    setSlider("slider8", theta[backRightUpperLegId]);
    setVal("val8", theta[backRightUpperLegId]);
    setSlider("slider9", theta[backRightLowerLegId]);
    setVal("val9", theta[backRightLowerLegId]);

    setSlider("slider10", theta[tailBaseId]);
    setVal("val10", theta[tailBaseId]);
    setSlider("slider11", theta[tailTipId]);
    setVal("val11", theta[tailTipId]);

    setSlider("slider1", theta[headId]);
    setVal("val1", theta[headId]);
    setSlider("slider12", theta[headPitchId]);
    setVal("val12", theta[headPitchId]);
  } catch (e) {
    // ignore DOM errors if any
  }
}

// Hook the animation update into the main render loop by calling updateAnimationFrame
// from within render to keep everything synchronized. We call it at the start of
// each frame before traversing the scene so transforms are up-to-date.
