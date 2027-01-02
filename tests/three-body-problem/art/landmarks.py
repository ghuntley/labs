"""Finds the 478 landmarks of a face with MediaPipe's face landmarker (Apache-2.0).
python landmarks.py in.png out.npy [in2.png out2.npy ...]
Needs `pip install mediapipe` and face_landmarker.task (from storage.googleapis.com/mediapipe-models) in $MP_TASK."""
import os, sys
import numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

task = os.environ.get('MP_TASK', '/tmp/mp/face_landmarker.task')
det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=task), num_faces=1, min_face_detection_confidence=.2))
for a, b in zip(sys.argv[1::2], sys.argv[2::2]):
    img = mp.Image.create_from_file(a)
    r = det.detect(img)
    if not r.face_landmarks: sys.exit('no face in ' + a)
    np.save(b, np.array([[p.x * img.width, p.y * img.height, p.z * img.width] for p in r.face_landmarks[0]], np.float32))
