import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DoubleSide, Vector3, Quaternion, Euler } from "three";

// Loads room.glb and pulls the two reference objects out of it. CAM_REF and
// FIRE_ORIGIN are the contract with Blender: the model decides where the
// viewer stands and where the fire burns, not this file.
//
// No DRACOLoader. The model is 488 triangles, and the Draco decoder costs a
// quarter of a megabyte to save fourteen kilobytes -- so the model ships
// uncompressed and the decoder never enters the bundle.

const MODEL_URL = "/assets/scene/room.glb";

export async function loadRoom() {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(MODEL_URL);
  const root = gltf.scene;

  const cameraRef = root.getObjectByName("CAM_REF");
  const fireRef = root.getObjectByName("FIRE_ORIGIN");

  if (!cameraRef) throw new Error("room.glb is missing CAM_REF.");
  if (!fireRef) throw new Error("room.glb is missing FIRE_ORIGIN.");

  // World-space, so a future re-export that parents things differently still
  // resolves to the same place.
  const cameraPosition = new Vector3();
  const cameraQuaternion = new Quaternion();
  cameraRef.getWorldPosition(cameraPosition);
  cameraRef.getWorldQuaternion(cameraQuaternion);

  const firePosition = new Vector3();
  fireRef.getWorldPosition(firePosition);

  // The reference objects are markers, not scenery.
  cameraRef.removeFromParent();
  fireRef.removeFromParent();

  // The room is built from single-sided planes, and which way a plane faces
  // is easy to get wrong in Blender. Rendering both sides costs nothing at
  // this triangle count and removes a whole category of "wall is invisible"
  // bugs -- including ones a future re-export could reintroduce.
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.material.side = DoubleSide;
    object.castShadow = false;
    object.receiveShadow = false;
  });

  const fov = gltf.cameras?.[0]?.fov ?? 32.3;

  return {
    root,
    cameraPosition,
    cameraRotation: new Euler().setFromQuaternion(cameraQuaternion, "YXZ"),
    firePosition,
    fov,
    dispose() {
      root.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose());
        else object.material?.dispose();
      });
    },
  };
}
