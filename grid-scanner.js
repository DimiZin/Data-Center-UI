/**
 * Grid Scanner Widget for Blogger - Military/Industrial Control Panel Interface
 * A professional engineering interface inspired by military data centers and laboratory monitoring panels
 */

class GridScanner {
  constructor(container, config = {}) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // Default configuration
    this.config = {
      colors: {
        primary: '#f44336',
        secondary: '#eab868',
        white: '#ffffff',
        background: 'transparent'
      },
      animation: {
        nodePulseSpeed: 0.5,
        dataPacketSpeed: 0.3,
        glowIntensity: 0.7,
        animationSpeed: 1
      }
    };

    // Apply user configuration
    Object.assign(this.config, config);

    // Animation state
    this.animationId = null;
    this.isVisible = true;
    this.lastTime = 0;
    this.pulseOffset = 0;
    
    // Interface modules
    this.modules = {
      network: { x: 10, y: 10, width: 120, height: 60 },
      signal: { x: 140, y: 10, width: 150, height: 30 },
      databus: { x: 140, y: 50, width: 150, height: 30 }
    };
    
    // Data state
    this.data = {
      networkActiveNodes: 84,
      signalStrength: 0.34,
      busActivity: 65,
      connectionStatus: 'ONLINE',
      latency: '0.34ms'
    };
    
    // Data packets for animation
    this.dataPackets = [];
    
    // Visibility observer
    this.visibilityObserver = null;
    
    // Resize observer
    this.resizeObserver = null;
    
    // Initialize
    this.init();
  }
  
  init() {
    // Setup canvas in container
    this.container.appendChild(this.canvas);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    
    // Set up observers
    this.observeVisibility();
    this.observeResize();
    
    // Initial resize
    this.resize();
    
    // Start animation loop
    this.start();
  }
  
  resize() {
    const rect = this.container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    
    if (this.ctx) {
      this.ctx.scale(dpr, dpr);
    }
  }
  
  update(time) {
    if (!this.isVisible) return;
    
    // Calculate delta time for smooth animation
    const delta = time - this.lastTime;
    this.lastTime = time;
    
    // Update pulse animation
    this.pulseOffset += 0.02 * this.config.animation.animationSpeed * (delta / 16);
    
    // Update data packets
    for (let i = this.dataPackets.length - 1; i >= 0; i--) {
      const packet = this.dataPackets[i];
      packet.progress += packet.speed * this.config.animation.dataPacketSpeed * this.config.animation.animationSpeed * (delta / 16);
      
      if (packet.progress > 1) {
        this.dataPackets.splice(i, 1);
      }
    }
    
    // Occasionally add new data packets
    if (Math.random() < 0.02 * this.config.animation.animationSpeed && this.dataPackets.length < 3) {
      const module = Math.floor(Math.random() * 3);
      this.dataPackets.push({
        x: module === 0 ? this.modules.network.x : 
           module === 1 ? this.modules.signal.x : this.modules.databus.x,
        y: module === 0 ? this.modules.network.y + 20 : 
           module === 1 ? this.modules.signal.y + 15 : this.modules.databus.y + 15,
        progress: 0,
        speed: 0.01 + Math.random() * 0.02,
        width: 4,
        module
      });
    }
  }
  
  render() {
    const ctx = this.ctx;
    
    // Clear canvas with transparent background
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    if (!this.isVisible) return;
    
    // Draw border frame
    ctx.strokeStyle = this.config.colors.white;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, this.canvas.width - 1, this.canvas.height - 1);
    
    // Draw corners with small brackets
    this.drawCorners(ctx);
    
    // Draw interface modules
    this.drawNetworkModule(ctx);
    this.drawSignalModule(ctx);
    this.drawDataBusModule(ctx);
    
    // Draw labels
    this.drawLabels(ctx);
    
    // Draw data packets
    this.drawDataPackets(ctx);
  }
  
  drawCorners(ctx) {
    // Small corner brackets with ticks
    ctx.strokeStyle = this.config.colors.white;
    ctx.lineWidth = 1;
    
    const size = 8;
    const spacing = 5;
    
    // Top-left corner
    ctx.beginPath();
    ctx.moveTo(spacing, 0);
    ctx.lineTo(spacing, size);
    ctx.lineTo(0, size);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(this.canvas.width - spacing, 0);
    ctx.lineTo(this.canvas.width - spacing, size);
    ctx.lineTo(this.canvas.width, size);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(spacing, this.canvas.height);
    ctx.lineTo(spacing, this.canvas.height - size);
    ctx.lineTo(0, this.canvas.height - size);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(this.canvas.width - spacing, this.canvas.height);
    ctx.lineTo(this.canvas.width - spacing, this.canvas.height - size);
    ctx.lineTo(this.canvas.width, this.canvas.height - size);
    ctx.stroke();
  }
  
  drawNetworkModule(ctx) {
    const module = this.modules.network;
    
    // Module title
    this.drawText(ctx, 'NETWORK', module.x + 2, module.y + 10, 10);
    
    // Draw grid of nodes (asymmetric module)
    const nodeSize = 4;
    const spacingX = 20;
    const spacingY = 20;
    
    ctx.strokeStyle = this.config.colors.white;
    ctx.lineWidth = 1;
    
    // First row
    for (let i = 0; i < 3; i++) {
      const x = module.x + 10 + i * spacingX;
      const y = module.y + 25;
      
      // Draw node with pulse effect
      const pulse = Math.sin(this.pulseOffset + (i * 0.5)) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(x, y, nodeSize + pulse * 1.5, 0, Math.PI * 2);
      
      if (Math.random() > 0.8) {
        const gradient = ctx.createRadialGradient(
          x, y, nodeSize,
          x, y, nodeSize * 2
        );
        gradient.addColorStop(0, this.config.colors.primary);
        gradient.addColorStop(1, 'rgba(244, 67, 54, 0)');
        
        ctx.fillStyle = gradient;
        ctx.fill();
      } else {
        ctx.fillStyle = this.config.colors.white;
        ctx.fill();
      }
      
      ctx.stroke();
    }
    
    // Second row
    for (let i = 0; i < 2; i++) {
      const x = module.x + 15 + i * spacingX;
      const y = module.y + 40;
      
      // Draw node with pulse effect
      const pulse = Math.sin(this.pulseOffset + 2 + (i * 0.5)) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(x, y, nodeSize + pulse * 1.5, 0, Math.PI * 2);
      
      if (Math.random() > 0.8) {
        const gradient = ctx.createRadialGradient(
          x, y, nodeSize,
          x, y, nodeSize * 2
        );
        gradient.addColorStop(0, this.config.colors.primary);
        gradient.addColorStop(1, 'rgba(244, 67, 54, 0)');
        
        ctx.fillStyle = gradient;
        ctx.fill();
      } else {
        ctx.fillStyle = this.config.colors.white;
        ctx.fill();
      }
      
      ctx.stroke();
    }
    
    // Draw connection lines between nodes
    ctx.strokeStyle = this.config.colors.secondary;
    ctx.lineWidth = 1;
    
    // Connect first row
    ctx.beginPath();
    ctx.moveTo(module.x + 10, module.y + 25);
    ctx.lineTo(module.x + 30, module.y + 25);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(module.x + 50, module.y + 25);
    ctx.lineTo(module.x + 70, module.y + 25);
    ctx.stroke();
    
    // Connect second row
    ctx.beginPath();
    ctx.moveTo(module.x + 15, module.y + 40);
    ctx.lineTo(module.x + 35, module.y + 40);
    ctx.stroke();
    
    // Connect rows
    ctx.beginPath();
    ctx.moveTo(module.x + 10, module.y + 25);
    ctx.lineTo(module.x + 15, module.y + 40);
    ctx.stroke();
    
    // Status indicator
    this.drawText(ctx, `${this.data.networkActiveNodes}%`, 
      module.x + 80, module.y + 45, 10);
  }
  
  drawSignalModule(ctx) {
    const module = this.modules.signal;
    
    // Module title
    this.drawText(ctx, 'SIGNAL', module.x + 2, module.y + 10, 10);
    
    // Draw progress bar (signal strength)
    ctx.fillStyle = this.config.colors.secondary;
    ctx.fillRect(module.x + 60, module.y + 12, 
      80 * this.data.signalStrength, 6);
    
    // Draw border around progress bar
    ctx.strokeStyle = this.config.colors.white;
    ctx.lineWidth = 1;
    ctx.strokeRect(module.x + 60, module.y + 12, 80, 6);
    
    // Draw signal strength text
    const signalText = `${(this.data.signalStrength * 100).toFixed(0)}%`;
    this.drawText(ctx, signalText, 
      module.x + 145, module.y + 17, 10);
  }
  
  drawDataBusModule(ctx) {
    const module = this.modules.databus;
    
    // Module title
    this.drawText(ctx, 'DATA BUS', module.x + 2, module.y + 10, 10);
    
    // Draw bus lines with direction indicators
    ctx.strokeStyle = this.config.colors.white;
    ctx.lineWidth = 1;
    
    // Bus line
    ctx.beginPath();
    ctx.moveTo(module.x + 60, module.y + 15);
    ctx.lineTo(module.x + 130, module.y + 15);
    ctx.stroke();
    
    // Direction indicators
    const direction = Math.floor(this.pulseOffset * 2) % 2;
    if (direction === 0) {
      ctx.beginPath();
      ctx.moveTo(module.x + 120, module.y + 12);
      ctx.lineTo(module.x + 130, module.y + 15);
      ctx.lineTo(module.x + 120, module.y + 18);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(module.x + 70, module.y + 12);
      ctx.lineTo(module.x + 60, module.y + 15);
      ctx.lineTo(module.x + 70, module.y + 18);
      ctx.stroke();
    }
    
    // Activity indicator
    this.drawText(ctx, `${this.data.busActivity}%`, 
      module.x + 145, module.y + 17, 10);
  }
  
  drawLabels(ctx) {
    // Draw small technical labels at positions
    const labels = [
      { text: 'SCAN', x: 80, y: 20 },
      { text: 'GRID', x: 40, y: 55 },
      { text: 'CPU', x: 120, y: 75 },
      { text: 'MEM', x: 160, y: 75 },
      { text: 'STATUS', x: 100, y: 85 },
    ];
    
    ctx.fillStyle = this.config.colors.white;
    ctx.font = '10px "Courier New", monospace';
    
    for (const label of labels) {
      const alpha = Math.sin(this.pulseOffset + label.x * 0.1) * 0.3 + 0.7;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.fillText(label.text, label.x, label.y);
    }
    
    // Connection status
    this.drawText(ctx, this.data.connectionStatus, 
      this.canvas.width - 80, this.canvas.height - 10, 10);
    
    // Latency value
    this.drawText(ctx, this.data.latency, 
      this.canvas.width - 80, this.canvas.height - 25, 10);
  }
  
  drawDataPackets(ctx) {
    for (const packet of this.dataPackets) {
      const progress = packet.progress;
      
      // Calculate position along the bus
      let x = packet.x + (progress * 70);  // Move within module width
      
      // Set packet color based on module type
      ctx.fillStyle = this.config.colors.primary;
      
      // Draw packet with subtle glow
      const gradient = ctx.createRadialGradient(
        x, packet.y, 2,
        x, packet.y, 4
      );
      gradient.addColorStop(0, this.config.colors.primary);
      gradient.addColorStop(1, 'rgba(244, 67, 54, 0)');
      
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, packet.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  
  drawText(ctx, text, x, y, size) {
    ctx.font = `${size}px "Courier New", monospace`;
    ctx.fillStyle = this.config.colors.white;
    ctx.fillText(text, x, y);
  }
  
  start() {
    if (this.animationId) return;
    
    const animate = (time) => {
      this.update(time);
      this.render();
      this.animationId = requestAnimationFrame(animate);
    };
    
    this.animationId = requestAnimationFrame(animate);
  }
  
  stop() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }
  
  observeVisibility() {
    // Clean up existing observer
    if (this.visibilityObserver) {
      this.visibilityObserver.disconnect();
    }
    
    const callback = (entries) => {
      for (const entry of entries) {
        this.isVisible = entry.isIntersecting;
      }
      
      // Start or stop animation based on visibility
      if (this.isVisible && !this.animationId) {
        this.start();
      } else if (!this.isVisible && this.animationId) {
        this.stop();
      }
    };
    
    this.visibilityObserver = new IntersectionObserver(callback, {
      root: null,
      threshold: 0.1
    });
    
    this.visibilityObserver.observe(this.canvas);
  }
  
  observeResize() {
    // Clean up existing observer
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    
    const callback = () => {
      this.resize();
    };
    
    this.resizeObserver = new ResizeObserver(callback);
    this.resizeObserver.observe(this.container);
  }
  
  destroy() {
    this.stop();
    
    if (this.visibilityObserver) {
      this.visibilityObserver.disconnect();
    }
    
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    
    // Remove canvas from container
    if (this.canvas && this.container.contains(this.canvas)) {
      this.container.removeChild(this.canvas);
    }
  }
}

// Export for global usage
if (typeof window !== 'undefined') {
  window.GridScanner = GridScanner;
}