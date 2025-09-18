import { getClusterColor } from './viz_utils.js';

class ShowNode {
  constructor(p, show, index, total) {
    this.p = p;
    this.show = show;
    this.index = index;
    this.total = total;
    this.anchor = p.createVector(0, 0);
    this.position = p.createVector(0, 0);
    this.radius = 60;
    this.color = p.color(255);
    this.bounceHeight = 120;
    this.spread = 60;
  }

  setAnchor(x, groundY) {
    this.anchor.set(x, groundY);
    this.position.set(x, groundY - this.bounceHeight * 0.5);
  }

  setBounceHeight(height) {
    this.bounceHeight = height;
    this.position.set(this.anchor.x, this.anchor.y - height * 0.5);
    this.radius = Math.max(40, height * 0.4 + this.spread);
  }

  setSpread(spread) {
    this.spread = spread;
    this.radius = Math.max(40, this.bounceHeight * 0.4 + this.spread);
  }

  setColor(hex) {
    this.color = this.p.color(hex);
  }
}

class Particle {
  constructor(p, showNode, system) {
    this.p = p;
    this.showNode = showNode;
    this.system = system;
    this.groundY = system.groundY;
    this.gravity = system.gravity;

    const startHeight = this.p.random(showNode.bounceHeight * 0.2, showNode.bounceHeight);
    this.position = this.p.createVector(
      showNode.anchor.x + this.p.randomGaussian() * showNode.spread,
      this.groundY - startHeight
    );
    this.velocity = this.p.createVector(this.p.random(-0.5, 0.5), -Math.sqrt(2 * this.gravity * startHeight));

    this.size = this.p.random(2.2, 4.8);
    this.oscillation = {
      amplitude: this.p.random(6, 16),
      speed: this.p.random(0.008, 0.02),
      phase: this.p.random(Math.PI * 2),
    };
  }

  update() {
    // gravity
    this.velocity.y += this.gravity;
    this.position.add(this.velocity);

    // horizontal spring towards anchor with jitter
    const spring = (this.showNode.anchor.x - this.position.x) * 0.0025;
    this.velocity.x += spring + this.p.random(-0.015, 0.015);
    this.velocity.x *= 0.985;

    // lateral oscillation for drift
    const drift = Math.sin(this.oscillation.phase + this.p.frameCount * this.oscillation.speed)
      * this.oscillation.amplitude
      * 0.04;
    this.position.x += drift;

    // bounce off the ground
    if (this.position.y >= this.groundY) {
      this.position.y = this.groundY;
      const bounceRatio = this.p.random(0.55, 1.05);
      const desiredHeight = Math.max(16, this.showNode.bounceHeight * bounceRatio);
      const speed = Math.sqrt(2 * this.gravity * desiredHeight);
      this.velocity.y = -speed;
      // small horizontal kick on bounce for variation
      this.velocity.x += this.p.random(-0.12, 0.12);
    }

    // keep within screen bounds softly
    const margin = 40;
    if (this.position.x < margin) {
      this.position.x = margin;
      this.velocity.x *= -0.4;
    } else if (this.position.x > this.system.bounds.width - margin) {
      this.position.x = this.system.bounds.width - margin;
      this.velocity.x *= -0.4;
    }
  }

  draw(pg, alpha = 200) {
    pg.noStroke();
    const c = this.showNode.color;
    pg.fill(this.p.red(c), this.p.green(c), this.p.blue(c), alpha);
    pg.circle(this.position.x, this.position.y, this.size);
  }
}

class ParticleSystem {
  constructor(p) {
    this.p = p;
    this.showNodes = [];
    this.particles = [];
    this.bounds = { width: 0, height: 0 };
    this.highlightedTitle = null;

    this.gravity = 0.35;
    this.groundMargin = 60;
    this.sidePadding = 80;
    this.minBounceHeight = 80;
    this.maxBounceHeight = 240;
    this.minParticlesPerShow = 35;
    this.maxParticlesPerShow = 260;
    this.groundY = 0;
  }

  resize(width, height) {
    this.bounds = { width, height };
    this.groundY = height - this.groundMargin;
    this.maxBounceHeight = Math.max(this.minBounceHeight + 60, height * 0.6);
    this.layoutNodes();
    this.reseedParticles();
  }

  setShows(shows) {
    this.showNodes = shows.map((show, index) => new ShowNode(this.p, show, index, shows.length));
    if (this.bounds.width && this.bounds.height) {
      this.layoutNodes();
      this.rebuildParticles();
    }
  }

  layoutNodes() {
    const { width } = this.bounds;
    if (!width || !this.showNodes.length) return;

    const spacing = (width - this.sidePadding * 2) / Math.max(1, this.showNodes.length - 1);
    this.showNodes.forEach((node, idx) => {
      const x = this.showNodes.length === 1
        ? width / 2
        : this.sidePadding + spacing * idx;
      node.setAnchor(x, this.groundY);
    });
  }

  reseedParticles() {
    if (!this.showNodes.length) return;
    this.rebuildParticles();
  }

  rebuildParticles() {
    if (!this.showNodes.length) {
      this.particles = [];
      return;
    }

    const maxViewers = this.showNodes.reduce(
      (max, node) => Math.max(max, node.show.viewerCount || 0),
      0
    ) || 1;

    this.particles = [];
    this.showNodes.forEach((node) => {
      const viewerRatio = Math.max(0.05, (node.show.viewerCount || 0) / maxViewers);
      const bounceHeight = this.p.map(
        viewerRatio,
        0,
        1,
        this.minBounceHeight,
        this.maxBounceHeight
      );
      node.setBounceHeight(bounceHeight);
      node.setSpread(this.p.map(viewerRatio, 0, 1, 30, 110));
      node.setColor(getClusterColor(node.index, this.showNodes.length));

      const particleCount = Math.round(
        this.p.lerp(this.minParticlesPerShow, this.maxParticlesPerShow, viewerRatio)
      );

      for (let i = 0; i < particleCount; i += 1) {
        this.particles.push(new Particle(this.p, node, this));
      }
    });
  }

  updateAndDraw(pg) {
    pg.background(0, 0, 0, 60);

    // optional ground glow
    pg.noStroke();
    pg.fill(30, 30, 30, 80);
    pg.rect(0, this.groundY, this.bounds.width, this.bounds.height - this.groundY);

    this.particles.forEach((particle) => {
      particle.update();
      const isHighlighted =
        this.highlightedTitle && particle.showNode.show.title === this.highlightedTitle;
      particle.draw(pg, isHighlighted ? 255 : 190);

      if (isHighlighted) {
        pg.push();
        const c = particle.showNode.color;
        pg.noFill();
        pg.stroke(this.p.red(c), this.p.green(c), this.p.blue(c), 180);
        pg.circle(particle.position.x, particle.position.y, particle.size * 2.2);
        pg.pop();
      }
    });
  }

  findShowAt(point, tolerance = 60) {
    let closest = null;
    let best = Infinity;
    for (const node of this.showNodes) {
      const dx = Math.abs(point.x - node.anchor.x);
      const dy = this.groundY - point.y;
      if (dx < node.spread + tolerance && dy >= -tolerance && dy <= node.bounceHeight + tolerance) {
        const distScore = dx + Math.abs(dy - node.bounceHeight * 0.5);
        if (distScore < best) {
          best = distScore;
          closest = node;
        }
      }
    }
    return closest;
  }

  setHighlight(title) {
    this.highlightedTitle = title ?? null;
  }
}

export function initVisualization({ canvasParent, onHover }) {
  let system;
  let pendingShows = null;

  const sketch = (p) => {
    p.setup = () => {
      system = new ParticleSystem(p);
      const canvas = p.createCanvas(canvasParent.clientWidth, canvasParent.clientHeight, p.P2D);
      canvas.parent(canvasParent);
      p.background(0);
      if (pendingShows) {
        system.setShows(pendingShows);
        system.resize(p.width, p.height);
        pendingShows = null;
      }
    };

    p.windowResized = () => {
      p.resizeCanvas(canvasParent.clientWidth, canvasParent.clientHeight);
      system?.resize(p.width, p.height);
    };

    p.draw = () => {
      system?.updateAndDraw(p);
    };

    p.mouseMoved = () => {
      if (!system || !onHover) return;
      const node = system.findShowAt({ x: p.mouseX, y: p.mouseY });
      onHover(node?.show ?? null, node ? { x: node.anchor.x, y: node.anchor.y - node.bounceHeight * 0.7 } : null);
    };

    p.mouseClicked = () => {
      if (!system || !onHover) return;
      const node = system.findShowAt({ x: p.mouseX, y: p.mouseY }, 20);
      onHover(
        node?.show ?? null,
        node ? { x: node.anchor.x, y: node.anchor.y - node.bounceHeight * 0.7 } : null,
        { sticky: true }
      );
    };
  };

  const instance = new p5(sketch);

  return {
    setShows: (shows) => {
      if (system) {
        system.setShows(shows);
        system.resize(instance.width, instance.height);
      } else {
        pendingShows = shows;
      }
    },
    highlightShow: (title) => {
      system?.setHighlight(title);
    },
    destroy: () => instance.remove(),
  };
}
