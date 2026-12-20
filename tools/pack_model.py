"""Convert Google's MediaPipe DeepLab-v3 float32/1 to the offline browser format.

Run with Python 3.12, ai-edge-litert 2.5.0, numpy and flatbuffers. No network use.
The pinned graph is a MobileNetV2 encoder with a small DeepLab head.
"""
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import numpy as np
from ai_edge_litert import schema_py_generated as tf

SHA = "ff36e24d40547fe9e645e2f4e8745d1876d6e38b332d39a82f0bf0f5d1d561b3"
DEST = Path(__file__).resolve().parents[1] / ".agents/skills/little-crayon/assets/deeplab.bin"


def pack(raw):
    if sha256(raw).hexdigest() != SHA:
        raise ValueError("Expected the original MediaPipe DeepLab-v3 float32/1 model.")
    model = tf.Model.GetRootAsModel(raw, 0)
    graph = model.Subgraphs(0)
    layers = []
    payload = bytearray()

    def shape(i):
        return tuple(map(int, graph.Tensors(i).ShapeAsNumpy()))

    def floats(i):
        tensor = graph.Tensors(i)
        data = model.Buffers(tensor.Buffer()).DataAsNumpy()
        return np.frombuffer(data, dtype="<f4").reshape(shape(i))

    def add_filter(weights, bias):
        # Quantize to signed int8 per output channel, keeping float32 bias and scale.
        matrix = weights.reshape(len(bias), -1)
        scale = np.maximum(np.abs(matrix).max(axis=1) / 127, 1e-12)
        q = np.rint(matrix / scale[:, None]).clip(-127, 127).astype("i1")
        payload.extend(bias.astype("<f4").tobytes())
        payload.extend(scale.astype("<f4").tobytes())
        payload.extend(q.tobytes())
        assert len(payload) % 4 == 0

    B = tf.BuiltinOperator
    # IDs index activations (input is 0); only live activations are needed.
    ids = {graph.Inputs(0): 0}
    for index in range(graph.OperatorsLength()):
        op = graph.Operators(index)
        kind = model.OperatorCodes(op.OpcodeIndex()).DeprecatedBuiltinCode()
        x, out = op.Inputs(0), op.Outputs(0)
        _, side, _, c = shape(out)
        layer = dict(x=ids[x], side=side, c=c)
        if kind in (B.CONV_2D, B.DEPTHWISE_CONV_2D):
            depth = kind == B.DEPTHWISE_CONV_2D
            opts = tf.DepthwiseConv2DOptions() if depth else tf.Conv2DOptions()
            opts.Init(op.BuiltinOptions().Bytes, op.BuiltinOptions().Pos)
            kernel = floats(op.Inputs(1))
            if depth:
                kernel = kernel[0].transpose(2, 0, 1)
                assert opts.DepthMultiplier() == 1
            assert opts.Padding() == tf.Padding.SAME
            assert opts.StrideW() == opts.StrideH()
            assert opts.DilationWFactor() == opts.DilationHFactor()
            layer.update(op="depth" if depth else ("stem" if index == 0 else "point"),
                         stride=opts.StrideW(), dilation=opts.DilationWFactor(),
                         act=opts.FusedActivationFunction())
            add_filter(kernel, floats(op.Inputs(2)))
        elif kind == B.ADD:
            layer.update(op="add", other=ids[op.Inputs(1)])
        elif kind == B.AVERAGE_POOL_2D:
            assert side == 1
            layer.update(op="mean")
        elif kind == B.RESIZE_BILINEAR:
            # Broadcast the pooled branch during concat. Interpolate the final
            # 33x33 logits on the CPU with align_corners, just before argmax.
            assert index in (63, 68, 69)
            ids[out] = ids[x]
            continue
        elif kind == B.CONCATENATION:
            assert index == 65 and side == 33
            layer.update(op="concat", other=ids[op.Inputs(1)])
        else:
            raise ValueError(f"Unexpected op {kind} at {index}")
        layers.append(layer)
        ids[out] = len(layers)
    header = json.dumps(layers, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    return b"KSM1" + struct.pack("<I", len(header)) + header + payload


if __name__ == "__main__":
    dest = Path(sys.argv[2]) if len(sys.argv) > 2 else DEST
    dest.write_bytes(pack(Path(sys.argv[1]).read_bytes()))
    print(dest.name, dest.stat().st_size, "bytes")
