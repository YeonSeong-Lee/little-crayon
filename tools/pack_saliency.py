"""Pack the first dense prediction of U²-NetP for LittleSubject (no downloads).

Python 3.12, onnx 1.24 and numpy 2.5. Input is the release ONNX specified in
SALIENCY.txt. The graph uses a 32-pixel reference grid, scaled at inference.
"""
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import numpy as np
import onnx

SHA = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'


def pack(raw):
    if sha256(raw).hexdigest() != SHA:
        raise ValueError('Expected rembg v0.0.0 u2netp.onnx')
    graph = onnx.load_from_string(raw).graph
    tensors = {t.name: onnx.numpy_helper.to_array(t) for t in graph.initializer}
    ids = {graph.input[0].name: 0}
    layers = [dict(c=3, side=32)]
    payload = bytearray()
    for n in graph.node:
        # Shape subgraphs exist only to size half-pixel interpolation.
        if n.input[0:1] == [] or n.input[0] not in ids or n.op_type == 'Shape':
            continue
        x = ids[n.input[0]]
        side, channels = layers[x]['side'], layers[x]['c']
        args = {a.name: onnx.helper.get_attribute_value(a) for a in n.attribute}
        if n.op_type == 'Relu':
            assert layers[x]['op'] == 'stem'
            layers[x]['act'] = 1
            ids[n.output[0]] = x
            continue
        layer = dict(x=x, side=side, c=channels)
        if n.op_type == 'Conv':
            assert args['kernel_shape'] == [3, 3] and args['strides'] == [1, 1]
            kernel = tensors[n.input[1]].transpose(0, 2, 3, 1)
            bias = tensors[n.input[2]]
            assert kernel.shape[-1] == channels
            layer.update(op='stem', c=len(bias), stride=1, dilation=args['dilations'][0])
            matrix = kernel.reshape(len(bias), -1)
            # Some filters contain outliers several orders of magnitude larger
            # than most coefficients. Give small weights more of the int8 range.
            scale = np.maximum(np.abs(matrix).max(axis=1) / 127**3, 1e-20)
            q = np.rint(np.cbrt(matrix / scale[:, None])).clip(-127, 127).astype('i1')
            payload.extend(bias.astype('<f4').tobytes())
            payload.extend(scale.astype('<f4').tobytes())
            payload.extend(q.tobytes())
            assert len(payload) % 4 == 0
        elif n.op_type == 'MaxPool':
            assert side % 2 == 0
            layer.update(op='pool', side=side//2)
        elif n.op_type == 'Resize':
            assert args['coordinate_transformation_mode'] == b'pytorch_half_pixel'
            layer.update(op='resize', side=side*2)
        elif n.op_type in ('Concat', 'Add'):
            other = ids[n.input[1]]
            assert layers[other]['side'] == side and layers[other]['c'] == channels
            if n.op_type == 'Concat':
                layer.update(op='concat', other=other, c=channels*2)
            else:
                layer.update(op='add', other=other)
        else:
            raise ValueError(n.op_type)
        ids[n.output[0]] = len(layers)
        layers.append(layer)
        # Keep the native-resolution branch before the six-output fusion.
        if n.op_type == 'Conv' and n.input[1] == 'side1.weight':
            break
    assert layers[-1]['side'] == 32 and layers[-1]['c'] == 1
    header = json.dumps(layers[1:], separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    return b'KSM2' + struct.pack('<I', len(header)) + header + payload


if __name__ == '__main__':
    data = pack(Path(sys.argv[1]).read_bytes())
    Path(sys.argv[2]).write_bytes(data)
    print(len(data), 'bytes')
