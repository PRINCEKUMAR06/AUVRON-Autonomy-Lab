# Third-party model notices

## YOLOX-Nano ONNX checkpoint

The perception service downloads the YOLOX-Nano ONNX checkpoint from:

- Model: [hr16/yolox-onnx](https://huggingface.co/hr16/yolox-onnx)
- File: `yolox_nano.onnx`
- Direct source: https://huggingface.co/hr16/yolox-onnx/resolve/main/yolox_nano.onnx
- Checkpoint SHA-256: `c789161ed43c8269fcd4e67c67eeeb4e80c622da2eb296a20bc6007bd18a0b7d`
- File size: approximately 3.66 MB
- Licence shown by the model repository: Apache-2.0
- Upstream project: [Megvii-BaseDetection/YOLOX](https://github.com/Megvii-BaseDetection/YOLOX)

The service verifies the checkpoint SHA-256 before loading it. It uses ONNX Runtime
with the CPU execution provider and detects COCO class 0 (`person`). The model is
pretrained on COCO; it is not fine-tuned or validated for Indian road conditions.

AUVRON's application source remains under the repository MIT licence. The
third-party model checkpoint remains subject to its own Apache-2.0 terms.
Review upstream notices before redistribution; this notice is not legal advice.
