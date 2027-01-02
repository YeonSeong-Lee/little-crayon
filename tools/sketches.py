"""Original synthetic training pairs for the two vector generators.

Each sampler is evaluated twice with the same random stream at different
silliness levels. Keep the number/order of random draws independent of level.
This gives the network paired drawings with a shared pose and subject.
No source photos, remote datasets, or samples from the website are used.
"""
import numpy as np


def style_code(level):
    """Continuous, piecewise linear basis, mirrored in sketch.js."""
    u = 2*level-1
    return np.concatenate([u*3, u*3, np.maximum(u, 0)*2, np.minimum(u, 0)*2], 1)


def drawing(rng, coordinates, level, simplicity):
    """Four continuous pen targets share the path's conditioning and noise.

    A small, uneven face in a broad silhouette is the exaggerated end of
    the scale. Simplification grows faster near that end, so the middle
    keeps recognizable landmarks. All four values are relative brush units.
    """
    s = level
    pressure = .72 + .34*s + .37*s*s + .09*simplicity
    wax = .59 + .37*s + .94*s*s + .14*simplicity
    face = 1.25 - .25*s - .59*s*s + .046*simplicity
    shortcut = .37 + .19*simplicity + .3*s + 1.35*s*s
    pen = np.concatenate([pressure, wax, face, shortcut], 1)
    pen += rng.normal(0, .022, pen.shape)
    return np.concatenate([coordinates.reshape(len(level), -1), pen], 1)


def animals(rng, level):
    n = len(level)
    s = level
    def noise(sd=1):
        return rng.normal(0, sd, (n, 1))

    def uniform():
        return rng.uniform(-1, 1, (n, 1))

    def choose(p):
        return rng.random((n, 1)) < p

    def xy(x, y):
        return np.concatenate(np.broadcast_arrays(x, y), axis=1)

    def transform(points, center, sx=1, sy=1, tilt=0):
        x, y = points[:, :, 0] * sx, points[:, :, 1] * sy
        c, s = np.cos(tilt), np.sin(tilt)
        return np.stack((c*x - s*y, s*x + c*y), axis=2) + center[:, None]

    def bean(center, rx, ry, count=8, tilt=0, cheeks=0):
        a = np.arange(count) * (2*np.pi/count)
        r = 1 + rng.normal(size=(n, count)) * (.025 + .085*s)
        x, y = np.cos(a), np.sin(a)
        shape = np.stack((r*x*(1+cheeks*y), r*y), axis=2)
        return transform(shape, center, rx, ry, tilt)

    def line(points):
        curve = np.broadcast_to(np.array(points), (n, len(points), 2))
        return curve + rng.normal(size=curve.shape) * (.022 + .07*s[:, :, None])

    species = rng.integers(0, 3, (n, 1))
    dog, cat, bird = (species == i for i in range(3))
    pointy = cat | (dog & choose(.51))
    # The nine continuous or binary hints are also extracted by the browser.
    yaw, tilt, width, size, bend, spacing, snout = [uniform() for _ in range(7)]
    # The same pet can sit, wave, hug, doze or jump in surprise. The last
    # four pose channels are independent of the photo and the style slider.
    # Keep a good sample of the default sit, including occasional raised paws.
    pose = rng.integers(0, 6, (n, 1))
    wave, love, sleepy, wow = (pose == i for i in range(1, 5))
    gesture = choose(.43) * (1-2*choose(.5)) * (~bird)
    cond = np.concatenate([dog*4, cat*4, bird*4, (2*pointy-1)*2, yaw*2, tilt*3,
                           width*2, size*2, gesture*3, bend*2, spacing*2, snout*2,
                           wave*4, love*4, sleepy*4, wow*4,
                           style_code(level)], 1)
    # Vary the pose independently of the observations. A tilted head, a tiny
    # waving paw, a happy tail and mismatched ears often travel together.
    raised = np.where(wave & ~bird & (gesture == 0), 1, gesture) * ~(love | sleepy | wow)
    bounce = uniform()
    lean = .12*bend + (.06+.09*s)*uniform() - raised*(.083+.075*wave)
    h = xy(lean + .045*yaw + .24*bird + .16*sleepy,
           -.235 + .09*s + .035*size + .05*bounce + .41*sleepy - .105*love - .094*wow)
    # A squat body, broad cheeks, little feet and uneven ears. The separate
    # size input still controls head size within each degree of exaggeration.
    rx = .526 + .365*s + .059*width + .087*size + noise(.038) - (.14+.08*s)*bird
    ry = .468 + .126*s + .059*size + noise(.034) - .048*bird
    turn = .21*tilt + noise(.052+.117*s) - raised*(.082+.14*wave) + .27*sleepy - .11*love
    body_width = .49 - .152*s + .075*width - .034*size + noise(.033) + .206*bird + .115*sleepy
    body = xy(-.13*bird-.21*sleepy, .43 - .015*s - .03*bounce - .066*bird + .11*sleepy - .065*wow)
    head = bean(h, rx, ry, 16, turn, .085 + .2*s + noise(.063))
    belly = bean(body, body_width, .501 - .15*s + noise(.021) - .039*bird - .105*sleepy, 12, -.65*lean, .18)
    skew = (2*choose(.5)-1)*s
    head_parts = []
    arms, feet = [], []
    for side in (-1, 1):
        # Ears and feathers share one pair of pen strokes.
        spike = line([[.32,-.62],[.53,-1.00],[.89,-1.54],[1.03,-1.34],
                      [1.03,-.89],[.98,-.29],[.75,-.30],[.41,-.41]])
        flop = line([[.5,-.68],[.95,-1.04],[1.34,-.61],[1.39,.12],
                     [1.19,.47],[.93,.25],[.86,-.31],[.64,-.44]])
        tuft = line([[-.09,-.78],[-.22,-1.04],[-.45,-1.28],[-.31,-1.44],
                     [-.03,-1.31],[.14,-1.08],[.19,-.86],[.1,-.79]])
        shape = np.where(bird[:, :, None], tuft, np.where(pointy[:, :, None], spike, flop))
        ear = transform(shape, xy(0*turn, 0*turn), side * (1 + noise(.055)),
                        1 + side*.13*skew + noise(.052+.08*s), noise(.04+.092*s))
        head_parts.append(transform(ear, h, rx, ry, turn))
        lifted = raised == side
        foot = bean(xy(side*(body_width*.553 + noise(.025) + .033*wow) - .054*bird - .21*sleepy,
                       .854 - .092*s - .03*bounce + noise(.022) + .088*bird - .087*wow - .116*bird*sleepy),
                    .191-.067*s+noise(.016), .129-.042*s+noise(.013), 8,
                    side*(-.18 + noise(.15) - .52*wow))
        wing = bean(xy(-.23+noise(.034)-.22*wave+.18*love-.24*sleepy-.31*wow,
                       .36+noise(.033)-.28*wave+.06*love+.165*sleepy-.43*wow),
                    .315+noise(.032)+.104*wave+.17*wow, .171+noise(.02), 8,
                    .25 + noise(.106)+.74*wave+.52*wow-.35*sleepy-.61*love, -.08)
        # The tip of the waving paw clears even a very large cheek. The
        # hugging paws meet the sides of the chest, the sleeping ones tuck
        # under the chin, and a surprised animal raises both paws at once.
        reach = .155-.029*s + lifted*(body_width*.87+.029+.065*wave) + .101*love + .232*wow
        paw = bean(xy(side*(reach + noise(.021)) + .155*sleepy,
                      .562 - lifted*(.224+.066*wave) - .041*love + .241*sleepy - .241*wow + noise(.025)),
                   .121-.039*s+noise(.011)+.019*(love | wow)+.055*lifted*wave,
                   .233-.093*s+noise(.017)+lifted*(.095+.127*wave)-.057*love-.043*sleepy+.026*wow, 8,
                   side*(.21 + lifted*(.82-.25*wave) - 1.26*love + 1.17*sleepy + .33*wow + noise(.116)))
        feet.append(foot)
        arms.append(np.where(bird[:, :, None], wing, paw))

    # Generate a curved tail with one shared centerline for both edges.
    up = uniform()
    l = .59 + .116*uniform() + cat*.085
    start = xy(-body_width*.59-.21*sleepy, .608+noise(.054))
    control = xy(-body_width-l*.73-.035*sleepy, .799-.108*s+noise(.046)+.15*sleepy)
    end = xy(-body_width-l*.82-.10*up+.076*sleepy, .20+.35*up+.016*sleepy-.27*wow)
    u = np.linspace(0,1,6)[None, :, None]
    mid = ((1-u)**2 * start[:, None] + 2*(1-u)*u*control[:, None] + u**2*end[:, None])
    d = (1-u)*(control-start)[:, None] + u*(end-control)[:, None]
    r = .108 + .024*uniform()
    v = np.stack((-d[:,:,1], d[:,:,0]), 2) * (r[:,:,None]/np.maximum(.15,np.linalg.norm(d, axis=2, keepdims=True)))
    tail = np.concatenate([mid+v, (mid-v)[:, ::-1]], 1)
    fan = line([[-.51,.48],[-.66,.43],[-.88,.31],[-1,.10],[-.92,.03],[-.78,.13],
                [-.83,-.04],[-.72,-.06],[-.61,.04],[-.54,.13],[-.43,.22],[-.39,.27]])
    tail = np.where(bird[:, :, None], fan + xy(-.23*sleepy,.172*sleepy)[:,None], tail)
    # Features live in the coordinate system of the generated head.
    mouth = .23+.078*snout+noise(.032)
    pupil = -.047 + .176*s + noise(.031) - .063*wow + .052*sleepy - .10*bird
    cx = yaw*(.188-.091*bird)
    gap = .425 + .109*s + .062*spacing + noise(.036) - .058*love + .053*wow - .095*bird
    eyes = np.stack([xy(cx-gap, pupil-.057*skew+noise(.022)),
                     xy(cx+gap, pupil+.057*skew+noise(.022))], 1)
    marks = np.stack([xy(cx,mouth), xy(cx,mouth+.203-.083*s+noise(.02)+.091*wow+.036*wave)], 1)
    pad = bean(xy(cx, mouth+.13), .48-.175*s+noise(.035), .34-.092*s+noise(.023))
    beak = line([[.78,.08],[1.06,.10],[1.59,.19],[1.47,.32],[1.31,.42],
                 [1.01,.43],[.84,.38],[.74,.25]])
    pad = np.where(bird[:, :, None], beak, pad)
    features = transform(np.concatenate([pad,eyes,marks],1), h, rx, ry, turn)
    bib = bean(xy(lean*.55-.22*sleepy, .432 + noise(.039)+.13*sleepy+.072*love-.064*wow),
               body_width*.68, .333+noise(.028)-.083*sleepy, 8, -lean)
    points = np.concatenate([head,belly,*head_parts,*arms,*feet,tail,features,bib], 1)
    return cond, drawing(rng, points, level, (size+1)*.5)


def contours(rng, level):
    """Learn to simplify, round, exaggerate and redraw arbitrary closed shapes.

    Pairs have corresponding vertices. Inputs include spiky and concave loops,
    boxes and long ribbons. The network predicts displacements in units of the
    bounding box, so a small island can be drawn as easily as a whole subject.
    """
    n = len(level)
    s = level[:, :, None]

    def uniform():
        return rng.uniform(-1, 1, (n, 1, 1))

    def blur(a):
        return .5 * a + .25 * (np.roll(a, 1, 1) + np.roll(a, -1, 1))

    def swing(a, t):
        return np.concatenate([a[:,:,:1]*np.cos(t) - a[:,:,1:]*np.sin(t),
                               a[:,:,:1]*np.sin(t) + a[:,:,1:]*np.cos(t)], 2)

    t = np.arange(32)[None, :, None] * (np.pi/16) + uniform()*np.pi
    a = np.concatenate([np.cos(t),np.sin(t)], 2)
    radial = rng.normal(size=(n, 32, 1))
    # Include smooth silhouettes and box-like objects as well as jagged loops.
    rough = np.where(uniform() < -.48, .1, 1.)
    shape = np.sign(a) * np.abs(a)**(.71 + uniform()*.59)
    shape *= 1 + np.clip(blur(blur(radial)) * .62*rough, -.76, .99)
    shape += blur(blur(rng.normal(size=(n,32,2))))*.34*rough
    shape = swing(shape * np.concatenate([1 + .83*uniform(), 1 + .83*uniform()],2), uniform()*np.pi)
    # Equidistant samples follow the same ring convention as the browser.
    ring = np.concatenate([shape,shape[:,:1]], 1)
    lengths = np.linalg.norm(np.diff(ring, axis=1), axis=2)
    stops = np.concatenate([np.zeros((n,1)), np.cumsum(lengths, axis=1)], 1)
    u = np.arange(32)/32 * stops[:, -1:]
    idx = (u[:, :, None] >= stops[:,None,1:]).sum(2)
    row = np.arange(n)[:,None]
    frac = ((u - stops[row,idx]) / lengths[row,idx])[:,:,None]
    curve = ring[row,idx]*(1-frac) + ring[row,idx+1]*frac
    curve -= (curve.max(1, keepdims=True) + curve.min(1, keepdims=True))/2
    curve /= np.ptp(curve,axis=1).max(1)[:,None,None]/2
    amount = (uniform()+1)*.5
    ph = uniform()*np.pi
    y = curve[:,:,1:]
    # Big, rounded upper halves, blunt tips, uneven baseline, and impulsive
    # straight shortcuts across little bumps. Keep the contact point legible.
    rounded = blur(curve)
    simplified = blur(blur(blur(rounded)))
    target = curve + (rounded-curve)*(.21+.52*amount+.27*s)
    target += (simplified-rounded)*amount*(.19+.81*s)
    # Detail controls smoothing. Silliness independently broadens the upper
    # part of the shape, compresses the base and introduces uneven strokes.
    target[:, :, :1] *= 1 + (.19-.16*y)*s
    target[:, :, 1:] *= 1 - .155*s
    target = swing(target, uniform()*(.012+.029*amount+.153*s))
    target += blur(blur(rng.normal(size=curve.shape)))*(.016+.029*amount+.148*s)
    target += np.sin(t*3+ph)*(.008+.079*s)
    delta = target - curve
    control = np.concatenate([curve.reshape(n,64)*1.8,
                              np.broadcast_to((amount[:,0]-.5)*4, (n,4)),
                              style_code(level)],1)
    return control, drawing(rng, delta, level, amount[:,0])

