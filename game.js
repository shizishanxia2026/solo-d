new Vue({
    el: '#app',
    data: {
        // 游戏状态
        gameStarted: false,
        gameWon: false,
        gameLost: false,
        
        // 游戏配置
        rows: 6,
        cols: 8,
        tileSize: 60,
        padding: 10,
        
        // 游戏数据
        board: [],
        selectedTile: null,
        currentLevel: 1,
        score: 0,
        steps: 0,
        timeLeft: 60,
        hints: 3,
        timer: null,
        
        // 动画相关
        animatingTiles: [],
        hintTiles: [],
        
        // 音效
        audioContext: null,
        
        // 可爱动物图案（使用emoji代表不同动物）
        animals: [
            '🐱', '🐶', '🐰', '🐻', '🐼', '🐨', 
            '🦊', '🐸', '🐵', '🐔', '🐧', '🦄'
        ]
    },
    computed: {
        canvasWidth() {
            return (this.cols + 2) * this.tileSize + this.padding * 2;
        },
        canvasHeight() {
            return (this.rows + 2) * this.tileSize + this.padding * 2;
        }
    },
    methods: {
        // 初始化音频系统
        initAudio() {
            try {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                console.log('Web Audio API not supported');
            }
        },
        
        // 播放音效
        playSound(type) {
            if (!this.audioContext) return;
            
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            
            switch (type) {
                case 'select':
                    oscillator.frequency.value = 440;
                    gainNode.gain.value = 0.1;
                    oscillator.start();
                    oscillator.stop(this.audioContext.currentTime + 0.1);
                    break;
                case 'match':
                    oscillator.frequency.value = 880;
                    gainNode.gain.value = 0.15;
                    oscillator.start();
                    oscillator.frequency.exponentialRampToValueAtTime(1760, this.audioContext.currentTime + 0.2);
                    oscillator.stop(this.audioContext.currentTime + 0.3);
                    break;
                case 'noMatch':
                    oscillator.frequency.value = 220;
                    gainNode.gain.value = 0.1;
                    oscillator.start();
                    oscillator.frequency.exponentialRampToValueAtTime(110, this.audioContext.currentTime + 0.15);
                    oscillator.stop(this.audioContext.currentTime + 0.2);
                    break;
                case 'win':
                    oscillator.frequency.value = 523;
                    gainNode.gain.value = 0.2;
                    oscillator.start();
                    oscillator.frequency.setValueAtTime(659, this.audioContext.currentTime + 0.15);
                    oscillator.frequency.setValueAtTime(784, this.audioContext.currentTime + 0.3);
                    oscillator.frequency.setValueAtTime(1047, this.audioContext.currentTime + 0.45);
                    oscillator.stop(this.audioContext.currentTime + 0.6);
                    break;
                case 'lose':
                    oscillator.frequency.value = 392;
                    gainNode.gain.value = 0.15;
                    oscillator.start();
                    oscillator.frequency.exponentialRampToValueAtTime(196, this.audioContext.currentTime + 0.5);
                    oscillator.stop(this.audioContext.currentTime + 0.6);
                    break;
                case 'hint':
                    oscillator.frequency.value = 660;
                    gainNode.gain.value = 0.1;
                    oscillator.start();
                    oscillator.frequency.setValueAtTime(880, this.audioContext.currentTime + 0.1);
                    oscillator.stop(this.audioContext.currentTime + 0.2);
                    break;
            }
        },
        
        // 开始游戏
        startGame() {
            this.initAudio();
            // 重置时间为当前关卡的时间
            this.timeLeft = Math.max(30, 60 - (this.currentLevel - 1) * 5);
            this.resetGameState();
            this.initializeBoard();
            this.startTimer();
            this.gameStarted = true;
            this.render();
        },
        
        // 重置游戏状态
        resetGameState() {
            this.gameWon = false;
            this.gameLost = false;
            this.score = 0;
            this.steps = 0;
            this.hints = 3;
            this.selectedTile = null;
            this.animatingTiles = [];
            this.hintTiles = [];
            
            if (this.timer) {
                clearInterval(this.timer);
                this.timer = null;
            }
        },
        
        // 重置游戏
        resetGame() {
            this.currentLevel = 1;
            this.timeLeft = 60;
            this.resetGameState();
            this.gameStarted = false;
            this.render();
        },
        
        // 下一关
        nextLevel() {
            this.currentLevel++;
            this.timeLeft = Math.max(30, 60 - (this.currentLevel - 1) * 5);
            this.resetGameState();
            this.initializeBoard();
            this.startTimer();
            this.gameStarted = true;
            this.render();
        },
        
        // 初始化游戏板
        initializeBoard() {
            // 计算总格子数，确保是偶数
            const totalTiles = this.rows * this.cols;
            const pairs = totalTiles / 2;
            
            // 确定可用的动物数量
            const availableAnimals = Math.min(this.animals.length, Math.max(6, this.currentLevel + 5));
            const animalsToUse = this.animals.slice(0, availableAnimals);
            
            // 创建配对数组
            let tiles = [];
            for (let i = 0; i < pairs; i++) {
                const animalIndex = i % animalsToUse.length;
                tiles.push(animalIndex + 1); // 从1开始，0表示空
                tiles.push(animalIndex + 1);
            }
            
            // 打乱数组
            this.shuffleArray(tiles);
            
            // 创建游戏板（+2是为了周围留出一圈空白用于路径计算）
            this.board = [];
            for (let r = 0; r < this.rows + 2; r++) {
                this.board[r] = [];
                for (let c = 0; c < this.cols + 2; c++) {
                    if (r === 0 || r === this.rows + 1 || c === 0 || c === this.cols + 1) {
                        this.board[r][c] = 0; // 边界为空
                    } else {
                        this.board[r][c] = tiles[(r - 1) * this.cols + (c - 1)];
                    }
                }
            }
            
            // 确保有解
            this.ensureSolvable();
        },
        
        // 打乱数组（Fisher-Yates算法）
        shuffleArray(array) {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]];
            }
            return array;
        },
        
        // 确保游戏板有解
        ensureSolvable() {
            let attempts = 0;
            while (!this.hasAnyMatch() && attempts < 100) {
                this.shuffleBoard();
                attempts++;
            }
        },
        
        // 洗牌
        shuffleBoard() {
            this.playSound('select');
            
            // 收集所有非零的格子
            const tiles = [];
            const positions = [];
            
            for (let r = 1; r <= this.rows; r++) {
                for (let c = 1; c <= this.cols; c++) {
                    if (this.board[r][c] !== 0) {
                        tiles.push(this.board[r][c]);
                        positions.push({ r, c });
                    }
                }
            }
            
            // 打乱
            this.shuffleArray(tiles);
            
            // 重新放置
            for (let i = 0; i < positions.length; i++) {
                this.board[positions[i].r][positions[i].c] = tiles[i];
            }
            
            this.ensureSolvable();
            this.render();
        },
        
        // 启动计时器
        startTimer() {
            this.timer = setInterval(() => {
                this.timeLeft--;
                if (this.timeLeft <= 0) {
                    this.endGame(false);
                }
            }, 1000);
        },
        
        // 结束游戏
        endGame(won) {
            if (this.timer) {
                clearInterval(this.timer);
                this.timer = null;
            }
            
            this.gameStarted = false;
            this.gameWon = won;
            this.gameLost = !won;
            
            this.playSound(won ? 'win' : 'lose');
        },
        
        // 格式化时间
        formatTime(seconds) {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        },
        
        // BFS路径查找算法（最多两拐角）
        findPath(r1, c1, r2, c2) {
            // 检查是否是相同的格子或不同的图案
            if (r1 === r2 && c1 === c2) return null;
            if (this.board[r1][c1] !== this.board[r2][c2]) return null;
            
            // 方向：上、右、下、左
            const directions = [
                { dr: -1, dc: 0 },
                { dr: 0, dc: 1 },
                { dr: 1, dc: 0 },
                { dr: 0, dc: -1 }
            ];
            
            // BFS队列元素：{ r, c, dir, turns, path }
            const queue = [];
            const visited = [];
            
            // 初始化访问数组
            for (let r = 0; r < this.rows + 2; r++) {
                visited[r] = [];
                for (let c = 0; c < this.cols + 2; c++) {
                    visited[r][c] = {};
                    for (let d = 0; d < 4; d++) {
                        visited[r][c][d] = Infinity;
                    }
                }
            }
            
            // 检查是否可以通过某个格子
            // 规则：可以通过空格子(0)、边界、或者目标格子
            const canPass = (r, c) => {
                // 检查边界
                if (!this.isValidMove(r, c)) return false;
                // 空格子或边界可以通过
                if (this.board[r][c] === 0) return true;
                // 目标格子可以到达
                if (r === r2 && c === c2) return true;
                // 其他有图案的格子不能通过
                return false;
            };
            
            // 从起点的四个方向开始
            for (let d = 0; d < 4; d++) {
                const nr = r1 + directions[d].dr;
                const nc = c1 + directions[d].dc;
                
                // 只有可以通过的格子才加入队列
                if (canPass(nr, nc)) {
                    // 检查是否到达目标
                    if (nr === r2 && nc === c2) {
                        return [{ r: r1, c: c1 }, { r: r2, c: c2 }];
                    }
                    
                    // 只有空格子才能加入队列继续搜索
                    if (this.board[nr][nc] === 0) {
                        queue.push({
                            r: nr,
                            c: nc,
                            dir: d,
                            turns: 0,
                            path: [{ r: r1, c: c1 }, { r: nr, c: nc }]
                        });
                        visited[nr][nc][d] = 0;
                    }
                }
            }
            
            while (queue.length > 0) {
                const current = queue.shift();
                
                // 尝试四个方向
                for (let d = 0; d < 4; d++) {
                    const nr = current.r + directions[d].dr;
                    const nc = current.c + directions[d].dc;
                    
                    let newTurns = current.turns;
                    if (d !== current.dir) {
                        newTurns++;
                    }
                    
                    // 最多允许2次拐弯
                    if (newTurns > 2) continue;
                    
                    // 检查是否可以移动
                    if (!canPass(nr, nc)) continue;
                    
                    // 检查是否有更优的路径（更少的拐弯）
                    if (visited[nr][nc][d] <= newTurns) continue;
                    
                    const newPath = [...current.path, { r: nr, c: nc }];
                    
                    // 检查是否到达目标
                    if (nr === r2 && nc === c2) {
                        return newPath;
                    }
                    
                    // 只有空格子才能继续（目标已经被检查过了）
                    if (this.board[nr][nc] === 0) {
                        visited[nr][nc][d] = newTurns;
                        queue.push({
                            r: nr,
                            c: nc,
                            dir: d,
                            turns: newTurns,
                            path: newPath
                        });
                    }
                }
            }
            
            return null;
        },
        
        // 检查是否可以移动到某个格子
        isValidMove(r, c) {
            if (r < 0 || r >= this.rows + 2 || c < 0 || c >= this.cols + 2) {
                return false;
            }
            return true;
        },
        
        // 检查是否有任何可匹配的对
        hasAnyMatch() {
            for (let r1 = 1; r1 <= this.rows; r1++) {
                for (let c1 = 1; c1 <= this.cols; c1++) {
                    if (this.board[r1][c1] === 0) continue;
                    
                    for (let r2 = 1; r2 <= this.rows; r2++) {
                        for (let c2 = 1; c2 <= this.cols; c2++) {
                            if (this.board[r2][c2] === 0) continue;
                            if (r1 === r2 && c1 === c2) continue;
                            
                            if (this.board[r1][c1] === this.board[r2][c2]) {
                                const path = this.findPath(r1, c1, r2, c2);
                                if (path) return true;
                            }
                        }
                    }
                }
            }
            return false;
        },
        
        // 找到一对可以消除的格子（用于提示）
        findHintPair() {
            for (let r1 = 1; r1 <= this.rows; r1++) {
                for (let c1 = 1; c1 <= this.cols; c1++) {
                    if (this.board[r1][c1] === 0) continue;
                    
                    for (let r2 = 1; r2 <= this.rows; r2++) {
                        for (let c2 = 1; c2 <= this.cols; c2++) {
                            if (this.board[r2][c2] === 0) continue;
                            if (r1 === r2 && c1 === c2) continue;
                            
                            if (this.board[r1][c1] === this.board[r2][c2]) {
                                const path = this.findPath(r1, c1, r2, c2);
                                if (path) {
                                    return { r1, c1, r2, c2, path };
                                }
                            }
                        }
                    }
                }
            }
            return null;
        },
        
        // 显示提示
        showHint() {
            if (this.hints <= 0) return;
            
            this.playSound('hint');
            const pair = this.findHintPair();
            
            if (pair) {
                this.hints--;
                this.hintTiles = [
                    { r: pair.r1, c: pair.c1 },
                    { r: pair.r2, c: pair.c2 }
                ];
                
                this.render();
                
                // 3秒后清除提示
                setTimeout(() => {
                    this.hintTiles = [];
                    this.render();
                }, 3000);
            } else {
                // 没有可消除的，提示洗牌
                alert('没有可消除的配对了，请点击洗牌！');
            }
        },
        
        // 处理点击
        handleClick(event) {
            if (!this.gameStarted || this.gameWon || this.gameLost || this.animatingTiles.length > 0) {
                return;
            }
            
            const canvas = document.getElementById('gameCanvas');
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            
            const x = (event.clientX - rect.left) * scaleX - this.padding;
            const y = (event.clientY - rect.top) * scaleY - this.padding;
            
            const c = Math.floor(x / this.tileSize);
            const r = Math.floor(y / this.tileSize);
            
            // 检查是否点击了有效的格子
            if (r < 1 || r > this.rows || c < 1 || c > this.cols) {
                return;
            }
            
            // 检查是否是空的格子
            if (this.board[r][c] === 0) {
                return;
            }
            
            this.playSound('select');
            
            if (this.selectedTile === null) {
                // 第一次点击，选中格子
                this.selectedTile = { r, c };
                this.render();
            } else {
                // 第二次点击，检查是否可以消除
                if (this.selectedTile.r === r && this.selectedTile.c === c) {
                    // 点击同一个格子，取消选中
                    this.selectedTile = null;
                    this.render();
                    return;
                }
                
                const path = this.findPath(
                    this.selectedTile.r, this.selectedTile.c,
                    r, c
                );
                
                if (path) {
                    // 可以消除
                    this.steps++;
                    this.playSound('match');
                    
                    // 添加动画
                    this.animatingTiles = [
                        { r: this.selectedTile.r, c: this.selectedTile.c, alpha: 1.0 },
                        { r, c, alpha: 1.0 }
                    ];
                    
                    // 绘制消除路径
                    this.renderPath(path);
                    
                    // 延迟执行消除动画
                    setTimeout(() => {
                        // 清除格子
                        this.board[this.selectedTile.r][this.selectedTile.c] = 0;
                        this.board[r][c] = 0;
                        
                        // 加分
                        this.score += 100 + (this.currentLevel - 1) * 20;
                        
                        // 清除选中
                        this.selectedTile = null;
                        this.animatingTiles = [];
                        
                        // 重绘
                        this.render();
                        
                        // 检查是否胜利
                        if (this.checkWin()) {
                            this.endGame(true);
                            return;
                        }
                        
                        // 检查是否需要洗牌
                        if (!this.hasAnyMatch()) {
                            setTimeout(() => {
                                alert('没有可消除的配对了，正在洗牌...');
                                this.shuffleBoard();
                            }, 500);
                        }
                    }, 300);
                } else {
                    // 不能消除
                    this.playSound('noMatch');
                    
                    // 短暂显示两个都被选中，然后取消
                    const prevSelected = this.selectedTile;
                    this.selectedTile = { r, c };
                    this.render();
                    
                    setTimeout(() => {
                        this.selectedTile = prevSelected;
                        this.render();
                    }, 300);
                }
            }
        },
        
        // 检查是否胜利
        checkWin() {
            for (let r = 1; r <= this.rows; r++) {
                for (let c = 1; c <= this.cols; c++) {
                    if (this.board[r][c] !== 0) {
                        return false;
                    }
                }
            }
            return true;
        },
        
        // 绘制消除路径
        renderPath(path) {
            const canvas = document.getElementById('gameCanvas');
            const ctx = canvas.getContext('2d');
            
            ctx.save();
            
            // 绘制路径线
            ctx.strokeStyle = '#ff6b6b';
            ctx.lineWidth = 4;
            ctx.setLineDash([10, 5]);
            ctx.lineCap = 'round';
            
            ctx.beginPath();
            for (let i = 0; i < path.length; i++) {
                const x = this.padding + path[i].c * this.tileSize + this.tileSize / 2;
                const y = this.padding + path[i].r * this.tileSize + this.tileSize / 2;
                
                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
            
            ctx.restore();
        },
        
        // 渲染游戏
        render() {
            const canvas = document.getElementById('gameCanvas');
            if (!canvas) return;
            
            const ctx = canvas.getContext('2d');
            
            // 清除画布
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            // 绘制背景
            ctx.fillStyle = '#edf2f7';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // 检查游戏板是否初始化
            if (!this.board || this.board.length === 0) {
                return;
            }
            
            // 绘制格子
            for (let r = 1; r <= this.rows; r++) {
                for (let c = 1; c <= this.cols; c++) {
                    const x = this.padding + c * this.tileSize;
                    const y = this.padding + r * this.tileSize;
                    
                    // 安全访问 board 数组
                    if (!this.board[r]) continue;
                    const value = this.board[r][c];
                    
                    if (value === 0) {
                        // 空格子
                        continue;
                    }
                    
                    // 检查是否在动画中
                    let isAnimating = false;
                    let animAlpha = 1.0;
                    
                    for (const tile of this.animatingTiles) {
                        if (tile.r === r && tile.c === c) {
                            isAnimating = true;
                            animAlpha = tile.alpha;
                            break;
                        }
                    }
                    
                    // 检查是否是提示格子
                    let isHint = false;
                    for (const tile of this.hintTiles) {
                        if (tile.r === r && tile.c === c) {
                            isHint = true;
                            break;
                        }
                    }
                    
                    // 检查是否被选中
                    const isSelected = this.selectedTile && 
                                       this.selectedTile.r === r && 
                                       this.selectedTile.c === c;
                    
                    // 绘制背景
                    ctx.save();
                    
                    if (isAnimating) {
                        ctx.globalAlpha = animAlpha;
                    }
                    
                    // 格子背景
                    const gradient = ctx.createLinearGradient(
                        x + 5, y + 5, 
                        x + this.tileSize - 5, y + this.tileSize - 5
                    );
                    
                    if (isSelected) {
                        gradient.addColorStop(0, '#ffd700');
                        gradient.addColorStop(1, '#ffed4e');
                    } else if (isHint) {
                        gradient.addColorStop(0, '#68d391');
                        gradient.addColorStop(1, '#48bb78');
                    } else {
                        gradient.addColorStop(0, '#ffffff');
                        gradient.addColorStop(1, '#f7fafc');
                    }
                    
                    // 绘制圆角矩形
                    const radius = 10;
                    ctx.fillStyle = gradient;
                    ctx.beginPath();
                    ctx.moveTo(x + 5 + radius, y + 5);
                    ctx.lineTo(x + this.tileSize - 5 - radius, y + 5);
                    ctx.quadraticCurveTo(x + this.tileSize - 5, y + 5, x + this.tileSize - 5, y + 5 + radius);
                    ctx.lineTo(x + this.tileSize - 5, y + this.tileSize - 5 - radius);
                    ctx.quadraticCurveTo(x + this.tileSize - 5, y + this.tileSize - 5, x + this.tileSize - 5 - radius, y + this.tileSize - 5);
                    ctx.lineTo(x + 5 + radius, y + this.tileSize - 5);
                    ctx.quadraticCurveTo(x + 5, y + this.tileSize - 5, x + 5, y + this.tileSize - 5 - radius);
                    ctx.lineTo(x + 5, y + 5 + radius);
                    ctx.quadraticCurveTo(x + 5, y + 5, x + 5 + radius, y + 5);
                    ctx.closePath();
                    ctx.fill();
                    
                    // 绘制边框
                    ctx.strokeStyle = isSelected ? '#ecc94b' : (isHint ? '#38a169' : '#cbd5e0');
                    ctx.lineWidth = isSelected ? 3 : 2;
                    ctx.stroke();
                    
                    // 绘制emoji
                    ctx.font = '36px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    
                    const emoji = this.animals[value - 1];
                    ctx.fillText(
                        emoji,
                        x + this.tileSize / 2,
                        y + this.tileSize / 2
                    );
                    
                    ctx.restore();
                }
            }
        }
    },
    mounted() {
        // 添加点击事件
        const canvas = document.getElementById('gameCanvas');
        if (canvas) {
            canvas.addEventListener('click', (event) => {
                this.handleClick(event);
            });
        }
        
        // 初始渲染
        this.render();
    }
});
