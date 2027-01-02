"""Train the offline sketch generators on Apple Silicon. No network or photo input.

Python 3.12, mlx==0.32.5, numpy==2.5.5. A run writes only the requested output.
The small MLP estimates the endpoint of a conditional straight probability path
from Gaussian noise to pen coordinates. At inference integrate the corresponding
velocity (estimate - x)/(1 - t) with fixed Euler steps up to t = 1.
"""
from argparse import ArgumentParser
from functools import partial
from pathlib import Path
import struct
import time

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
import numpy as np

from sketches import animals, contours


def dataset(sampler, rng, blocks):
    # Match observations, pose, stroke choices and view within a pair. Include
    # exact endpoints and the middle setting as well as continuous levels.
    pairs = []
    for _ in range(blocks):
        seed = rng.integers(2**32)
        levels = np.clip(rng.uniform(-.11, 1.11, (2048, 2)), 0, 1)
        low = sampler(np.random.default_rng(seed), levels[:, :1]*.5)
        high = sampler(np.random.default_rng(seed), .5+levels[:, 1:]*.5)
        assert np.array_equal(low[0][:, :-4], high[0][:, :-4])
        pairs.append([np.stack((a, b), 1).astype('f') for a,b in zip(low,high)])
    return [np.concatenate(parts, 0) for parts in zip(*pairs)]


def train(sampler, width, steps, seed):
    start = time.monotonic()
    mx.random.seed(seed)
    rng = np.random.default_rng(seed)
    cond, data = dataset(sampler, rng, 48)
    mean = data.mean((0,1), dtype='d').astype('f')
    scale = np.maximum(.025, data.std((0,1), dtype='d').astype('f'))
    c = mx.array(cond)
    y = mx.array((data-mean)/scale)
    dim = y.shape[2]
    layers = [nn.Linear(dim+c.shape[2]+4, width), nn.SiLU(),
              nn.Linear(width, width), nn.SiLU(), nn.Linear(width,width), nn.SiLU(),
              nn.Linear(width, dim)]
    model = nn.Sequential(*layers)
    opt = optim.AdamW(learning_rate=optim.cosine_decay(.002, steps, .0001), weight_decay=.005)
    state = [model.state, opt.state, mx.random.state]
    batch = 256  # pairs

    def loss(model, clean, hints):
        # A common noise vector and time let the loss supervise how much the
        # endpoints move when only the style slider changes.
        t = mx.random.uniform(shape=(batch,1))
        z = mx.random.normal(shape=(batch,dim))
        time_code = mx.concatenate([t*4-2, mx.sin(t*3.14159265)*2, mx.cos(t*3.14159265)*2, t*t*3], 1)
        inputs = [mx.concatenate([z*(1-t)+clean[:,i]*t, hints[:,i], time_code], 1)
                  for i in (0,1)]
        pred = model(mx.concatenate(inputs, 0))
        a = pred[:batch] - clean[:,0]
        b = pred[batch:] - clean[:,1]
        return mx.mean((.5*(mx.square(a)+mx.square(b)) + .35*mx.square(b-a)) /
                       (.16+(1-t)**2))

    grad = nn.value_and_grad(model, loss)

    @partial(mx.compile, inputs=state, outputs=state)
    def step(c, y):
        ix = mx.random.randint(0, y.shape[0], shape=(batch,))
        error, grads = grad(model,y[ix],c[ix])
        opt.update(model,grads)
        return error

    print(sampler.__name__, data.shape, 'paired samples prepared', flush=True)
    for i in range(steps):
        error = step(c,y)
        mx.eval(error, state)
        if (i+1) % 1000 == 0 or i == 0 or i+1 == steps:
            print(i+1, round(error.item(),5), round(time.monotonic()-start,1), 's', flush=True)

    # Store a symmetric int8 matrix and one float32 scale per output channel.
    # All rows contain a multiple of four coefficients for the WebGPU shader.
    result = bytearray(struct.pack('<III',dim,c.shape[2],width))
    result.extend(mean.astype('<f4').tobytes())
    result.extend(scale.astype('<f4').tobytes())
    for layer in layers[::2]:
        w = np.array(layer.weight)
        s = np.maximum(np.abs(w).max(1)/127, 1e-8)
        q = np.rint(w / s[:,None]).clip(-127,127).astype('i1')
        result.extend(np.array(layer.bias).astype('<f4').tobytes())
        result.extend(s.astype('<f4').tobytes())
        result.extend(q.tobytes())
    return result


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--steps', type=int, default=10000)
    args = parser.parse_args()
    if args.steps < 1:
        parser.error('--steps must be positive')
    if args.output.exists():
        parser.error('choose a new output filename')
    blob = b'KCF3' + train(animals, 256, args.steps, 137) + train(contours, 128, args.steps, 139)
    with args.output.open('xb') as output:
        output.write(blob)
    print(args.output, len(blob), 'bytes')

