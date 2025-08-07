document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const screens = {
        title: document.getElementById('title-screen'),
        settings: document.getElementById('settings-screen'),
        placement: document.getElementById('placement-screen'),
        game: document.getElementById('game-screen'),
    };
    const buttons = {
        play: document.getElementById('play-button'),
        settings: document.getElementById('settings-button'),
        saveSettings: document.getElementById('save-settings-button'),
        rotate: document.getElementById('rotate-button'),
        startGame: document.getElementById('start-game-button'),
        resetPlacement: document.getElementById('reset-placement-button'),
        randomPlacement: document.getElementById('random-placement-button'),
        playAgain: document.getElementById('play-again-button'),
        backToTitle: document.getElementById('back-to-title-button'),
    };
    const inputs = {
        gridSize: document.getElementById('grid-size-input'),
        difficulty: document.getElementById('difficulty-select'),
    };
    const grids = {
        placement: document.getElementById('placement-grid'),
        player: document.getElementById('player-grid'),
        ai: document.getElementById('ai-grid'),
    };
    const containers = {
        shipInventory: document.getElementById('ship-inventory'),
    };
    const statusDisplays = {
        placement: document.getElementById('placement-status'),
        game: document.getElementById('game-status'),
    };

    // --- Game State ---
    let state = {
        gridSize: 10,
        difficulty: 'easy', // 'easy' or 'normal'
        shipSizes: [5, 4, 3, 3, 2], // Standard Battleship ships
        playerBoard: [],
        aiBoard: [],
        playerShips: [],
        aiShips: [],
        currentScreen: 'title',
        selectedShip: null, // { element: HTMLElement, size: number, index: number }
        shipOrientation: 'horizontal', // 'horizontal' or 'vertical'
        placingShip: false, // Flag to indicate if a ship is being actively placed
        shipsToPlace: [], // Will hold copies of shipSizes initially
        allPlayerShipsPlaced: false,
        isPlayerTurn: true,
        gameOver: false,
        aiLastHit: null, // { row, col } for smarter AI (optional basic version)
        aiTargetingMode: false, // For smarter AI
        aiPotentialTargets: [], // For smarter AI
        aiHits: [], // Store AI hits {row, col} to avoid re-hitting
        currentHoveredCell: null // Track the currently hovered cell for rotation preview
    };

    // --- Constants ---
    const CELL_STATE = { EMPTY: 0, SHIP: 1, MISS: 2, HIT: 3, SUNK: 4, PLACEMENT_HOVER: 5 };
    const CELL_SIZE = 35; // Adjust as needed for visual size

    // --- Initialization ---
    function init() {
        // Initialize select and input values based on state defaults
        if (inputs.difficulty) {
            inputs.difficulty.value = state.difficulty;
        }
        if (inputs.gridSize) {
            inputs.gridSize.value = state.gridSize;
        }
        
        bindEventListeners();
        showScreen('title');
        loadSettings(); // Load saved settings or defaults
    }

    function loadSettings() {
        // Could potentially load from localStorage here
        state.gridSize = parseInt(inputs.gridSize.value, 10);
        if (inputs.difficulty && inputs.difficulty.value) {
            state.difficulty = inputs.difficulty.value;
            console.log("Loaded difficulty from settings:", state.difficulty);
        }
        updateGridCSSVariables();
    }

    // --- Screen Management ---
    function showScreen(screenName) {
        Object.values(screens).forEach(screen => screen.classList.remove('active'));
        if (screens[screenName]) {
            screens[screenName].classList.add('active');
            state.currentScreen = screenName;
        } else {
            console.error("Screen not found:", screenName);
        }
    }

    // --- Event Listeners ---
    function bindEventListeners() {
        buttons.play.addEventListener('click', () => {
             // Save the difficulty setting before starting placement
             state.difficulty = inputs.difficulty.value;
             console.log("Setting difficulty to:", state.difficulty); // Debug log
             
             // Reset necessary states before starting placement
            resetPlacementState();
            setupPlacementScreen();
            showScreen('placement');
        });
        buttons.settings.addEventListener('click', () => {
            // Sync settings inputs with current state values
            inputs.gridSize.value = state.gridSize;
            inputs.difficulty.value = state.difficulty;
            console.log("Opening settings. Current difficulty:", state.difficulty);
            showScreen('settings');
        });
        buttons.saveSettings.addEventListener('click', handleSaveSettings);
        buttons.rotate.addEventListener('click', rotateShip);
        buttons.startGame.addEventListener('click', startGame);
        buttons.resetPlacement.addEventListener('click', resetPlacement);
        buttons.randomPlacement.addEventListener('click', randomPlayerPlacement);
        buttons.playAgain.addEventListener('click', resetGame);
        buttons.backToTitle.addEventListener('click', () => {
            if (confirm("Are you sure you want to go back? Your ship placement will be lost.")) {
                showScreen('title');
            }
        });

        // Event delegation for grids
        grids.placement.addEventListener('mouseover', handlePlacementHover);
        grids.placement.addEventListener('mouseout', handlePlacementMouseOut);
        grids.placement.addEventListener('click', handlePlaceShipClick);
        grids.ai.addEventListener('click', handlePlayerAttack);

        // Ship selection
        containers.shipInventory.addEventListener('click', handleShipSelection);

        // Keyboard listener for rotation
        document.addEventListener('keydown', (e) => {
            if (state.currentScreen === 'placement' && state.selectedShip && e.key.toLowerCase() === 'r') {
                rotateShip();
            }
        });
    }

    // --- Settings ---
    function handleSaveSettings() {
        const newSize = parseInt(inputs.gridSize.value, 10);
        if (!isNaN(newSize) && newSize >= 5 && newSize <= 15) {
            if (newSize !== state.gridSize) {
                state.gridSize = newSize;
                 // Reset placement if size changes
                 resetPlacementState();
                 // If placement screen was active, need to rebuild it
                 if (state.currentScreen === 'placement') {
                      setupPlacementScreen();
                 }
            }
            // Save difficulty setting
            state.difficulty = inputs.difficulty.value;
            
            updateGridCSSVariables();
            showScreen('title'); // Go back to title after saving
        } else {
            alert('Invalid grid size. Please enter a number between 5 and 15.');
            inputs.gridSize.value = state.gridSize; // Reset to valid value
        }
    }

     function updateGridCSSVariables() {
        const root = document.documentElement;
        root.style.setProperty('--grid-size', state.gridSize);
        root.style.setProperty('--cell-size', `${CELL_SIZE}px`);
        // Apply to all grids
        Object.values(grids).forEach(grid => {
            if (grid) {
                grid.style.gridTemplateColumns = `repeat(${state.gridSize}, ${CELL_SIZE}px)`;
                grid.style.gridTemplateRows = `repeat(${state.gridSize}, ${CELL_SIZE}px)`;
                grid.style.width = `${state.gridSize * CELL_SIZE + 4}px`; // +4 for borders
                grid.style.height = `${state.gridSize * CELL_SIZE + 4}px`;
            }
        });
    }


    // --- Board Creation ---
    function createBoard(size) {
        return Array(size).fill(null).map(() => Array(size).fill(CELL_STATE.EMPTY));
    }

    function createGridDOM(gridElement, boardData, interactive = false, isPlayerBoard = false) {
        gridElement.innerHTML = ''; // Clear existing grid
        updateGridCSSVariables(); // Ensure CSS variables are set

        for (let r = 0; r < state.gridSize; r++) {
            for (let c = 0; c < state.gridSize; c++) {
                const cell = document.createElement('div');
                cell.classList.add('cell');
                cell.dataset.row = r;
                cell.dataset.col = c;
                updateCellAppearance(cell, boardData[r][c], isPlayerBoard); // Set initial appearance
                gridElement.appendChild(cell);
            }
        }
    }

     // --- Ship Placement ---
    function resetPlacementState() {
        state.playerBoard = createBoard(state.gridSize);
        state.playerShips = [];
        state.selectedShip = null;
        state.shipOrientation = 'horizontal';
        state.shipsToPlace = [...state.shipSizes]; // Reset list of ships
        state.allPlayerShipsPlaced = false;
        buttons.startGame.disabled = true;
        statusDisplays.placement.textContent = 'Select a ship to place.';
        statusDisplays.placement.classList.remove('error');
        // Reset AI board too, although it's placed later
        state.aiBoard = createBoard(state.gridSize);
        state.aiShips = [];
    }

    function setupPlacementScreen() {
        resetPlacementState(); // Ensure clean state
        createGridDOM(grids.placement, state.playerBoard, true, true); // Interactive player board
        renderShipInventory();
        updateGridCSSVariables(); // Ensure grid size is correct visually
    }

     function renderShipInventory() {
         containers.shipInventory.innerHTML = '<h3>Ships</h3>'; // Clear previous
         state.shipsToPlace.forEach((size, index) => {
             // Check if this specific ship size/index has already been placed
             const shipIsPlaced = state.playerShips.some(ship => ship.originalIndex === index);

             const shipDiv = document.createElement('div');
             shipDiv.classList.add('ship-item');
             shipDiv.dataset.size = size;
             shipDiv.dataset.index = index; // Keep track of which specific ship it is
             shipDiv.textContent = `Ship (${size} cells)`;

             if (shipIsPlaced) {
                 shipDiv.classList.add('placed');
             } else if (state.selectedShip && state.selectedShip.index === index) {
                 shipDiv.classList.add('selected');
             }
             containers.shipInventory.appendChild(shipDiv);
         });
     }


    function handleShipSelection(event) {
        const target = event.target;
        if (target.classList.contains('ship-item') && !target.classList.contains('placed')) {
            // Deselect previous
            if (state.selectedShip) {
                state.selectedShip.element.classList.remove('selected');
            }

            // Select new
            state.selectedShip = {
                element: target,
                size: parseInt(target.dataset.size, 10),
                index: parseInt(target.dataset.index, 10) // Store the original index
            };
            target.classList.add('selected');
            state.placingShip = true; // Indicate we are now trying to place this ship
            statusDisplays.placement.textContent = `Placing ship (Size: ${state.selectedShip.size}). Use 'R' to rotate. Click grid.`;
            statusDisplays.placement.classList.remove('error');

        }
    }

    function rotateShip() {
        if (!state.selectedShip || !state.placingShip) return; // Ensure a ship is selected and we are in placement mode
    
        state.shipOrientation = state.shipOrientation === 'horizontal' ? 'vertical' : 'horizontal';
    
        // --- Provide Immediate Feedback via Status Message ---
        statusDisplays.placement.textContent = `Placing ship (Size: ${state.selectedShip.size}, Orientation: ${state.shipOrientation}). Use 'R' to rotate. Click grid.`;
        statusDisplays.placement.classList.remove('error'); // Clear any previous error message
    
        // If we have a currently hovered cell, update the hover effect
        if (state.currentHoveredCell) {
            // Clear previous hover effects
            clearPlacementHovers();
            // Reapply hover effect with new orientation
            const row = parseInt(state.currentHoveredCell.dataset.row, 10);
            const col = parseInt(state.currentHoveredCell.dataset.col, 10);
            applyPlacementHover(row, col);
        }
    }

    function handlePlacementHover(event) {
        if (!state.placingShip || !event.target.classList.contains('cell')) return;

        const cell = event.target;
        // Store the currently hovered cell
        state.currentHoveredCell = cell;
        const row = parseInt(cell.dataset.row, 10);
        const col = parseInt(cell.dataset.col, 10);

        // Apply hover effect
        applyPlacementHover(row, col);
    }

    function applyPlacementHover(row, col) {
        clearPlacementHovers(); // Clear previous hover effects

        const { size } = state.selectedShip;
        const orientation = state.shipOrientation;
        const placementCells = [];
        let isValid = true;

        for (let i = 0; i < size; i++) {
            let r = row, c = col;
            if (orientation === 'horizontal') {
                c += i;
            } else {
                r += i;
            }

            const targetCell = grids.placement.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
            if (r >= state.gridSize || c >= state.gridSize || state.playerBoard[r][c] === CELL_STATE.SHIP) {
                isValid = false;
                // Still add the cell to highlight invalid area, but break check
                if (targetCell) placementCells.push(targetCell);
                 break; // Stop checking if invalid
            }
            if (targetCell) {
                 placementCells.push(targetCell);
            } else {
                // Cell doesn't exist (out of bounds based on initial click + orientation)
                isValid = false;
                break;
            }
        }
        // Ensure all cells were found and placement is valid
        if (placementCells.length !== size) isValid = false;

        // Apply hover classes
        placementCells.forEach(c => {
            c.classList.add(isValid ? 'placement-hover-valid' : 'placement-hover-invalid');
        });
    }

    function handlePlacementMouseOut(event) {
         if (!state.placingShip || !event.target.classList.contains('cell')) return;
         state.currentHoveredCell = null; // Clear the tracked hovered cell
         clearPlacementHovers();
    }

    function clearPlacementHovers() {
         grids.placement.querySelectorAll('.cell').forEach(c => {
            c.classList.remove('placement-hover-valid', 'placement-hover-invalid');
        });
    }


    function handlePlaceShipClick(event) {
        if (!state.placingShip || !event.target.classList.contains('cell')) return;

        const cell = event.target;
        const row = parseInt(cell.dataset.row, 10);
        const col = parseInt(cell.dataset.col, 10);
        const { size, index: originalIndex } = state.selectedShip;
        const orientation = state.shipOrientation;

        if (isValidPlacement(state.playerBoard, size, row, col, orientation)) {
            const shipCoords = [];
            for (let i = 0; i < size; i++) {
                let r = row, c = col;
                if (orientation === 'horizontal') c += i;
                else r += i;
                state.playerBoard[r][c] = CELL_STATE.SHIP;
                shipCoords.push({ r, c });
                const gridCell = grids.placement.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
                updateCellAppearance(gridCell, CELL_STATE.SHIP, true);
            }

            // Store ship details
            state.playerShips.push({
                id: `p_ship_${originalIndex}`,
                size: size,
                coords: shipCoords,
                hits: 0,
                sunk: false,
                originalIndex: originalIndex // Store the original index
            });

            // Update UI
            state.selectedShip.element.classList.add('placed');
            state.selectedShip.element.classList.remove('selected');
            state.selectedShip = null;
            state.placingShip = false;
            clearPlacementHovers();

            // Remove the placed ship size from the list (conceptually)
            // We manage this by tracking placed status via playerShips and originalIndex

            // Check if all ships are placed
            if (state.playerShips.length === state.shipSizes.length) {
                state.allPlayerShipsPlaced = true;
                buttons.startGame.disabled = false;
                statusDisplays.placement.textContent = 'All ships placed! Ready to start.';
            } else {
                 statusDisplays.placement.textContent = 'Ship placed. Select the next ship.';
                 renderShipInventory(); // Re-render to show placed status
            }
             statusDisplays.placement.classList.remove('error');


        } else {
            statusDisplays.placement.textContent = 'Invalid placement! Cannot place ship here (overlaps or out of bounds).';
            statusDisplays.placement.classList.add('error');
            // Maybe flash the invalid hover effect briefly
             clearPlacementHovers(); // Clear any lingering valid hovers
             // Re-apply invalid hover temporarily if possible (complex without tracking exact cells)
        }
    }

    function isValidPlacement(board, size, row, col, orientation) {
        for (let i = 0; i < size; i++) {
            let r = row, c = col;
            if (orientation === 'horizontal') c += i;
            else r += i;

            // Check bounds
            if (r >= state.gridSize || c >= state.gridSize) return false;
            // Check for overlap with existing ships
            if (board[r][c] !== CELL_STATE.EMPTY) return false;
             // Optional: Check for adjacent ships (standard Battleship rules)
             // This adds complexity, skipping for now for simplicity.
        }
        return true; // All checks passed
    }

    function resetPlacement() {
        if (confirm("Are you sure you want to reset your ship placement?")) {
             setupPlacementScreen(); // Re-initializes everything for placement
        }
    }

    // --- AI Ship Placement ---
    function placeAiShips() {
        state.aiBoard = createBoard(state.gridSize);
        state.aiShips = [];
        let aiShipIndex = 0;

        for (const size of state.shipSizes) {
            let placed = false;
            let attempts = 0; // Prevent infinite loops
            while (!placed && attempts < 100) {
                const orientation = Math.random() < 0.5 ? 'horizontal' : 'vertical';
                const row = Math.floor(Math.random() * state.gridSize);
                const col = Math.floor(Math.random() * state.gridSize);

                if (isValidPlacement(state.aiBoard, size, row, col, orientation)) {
                    const shipCoords = [];
                    for (let i = 0; i < size; i++) {
                        let r = row, c = col;
                        if (orientation === 'horizontal') c += i;
                        else r += i;
                        state.aiBoard[r][c] = CELL_STATE.SHIP; // Mark AI board (hidden)
                        shipCoords.push({ r, c });
                    }
                    state.aiShips.push({
                        id: `ai_ship_${aiShipIndex}`,
                        size: size,
                        coords: shipCoords,
                        hits: 0,
                        sunk: false,
                        originalIndex: aiShipIndex // Track original index if needed
                    });
                    placed = true;
                    aiShipIndex++;
                }
                attempts++;
            }
             if (!placed) {
                 console.error(`AI failed to place ship of size ${size} after 100 attempts!`);
                 // Handle this error - maybe reset placement or alert user
                 alert("Error: AI could not place all its ships. Please try reducing grid size or restarting.");
                 // Potentially reset the game or go back to title screen
                 resetGame();
                 return false; // Indicate failure
             }
        }
         console.log("AI Ships Placed (for debugging):", state.aiShips); // Debugging
         return true; // Indicate success
    }


    // --- Game Logic ---
    function startGame() {
        if (!state.allPlayerShipsPlaced) {
            alert("Please place all your ships first!");
            return;
        }

        // Place AI ships
        if (!placeAiShips()) {
            return; // Stop if AI placement failed
        }

        // Verify difficulty setting is correctly set
        console.log("Game starting with difficulty:", state.difficulty);

        // Setup Game Screen Grids
        createGridDOM(grids.player, state.playerBoard, false, true); // Player board (non-interactive)
        createGridDOM(grids.ai, createBoard(state.gridSize), true, false); // AI board (interactive, but initially empty visually)

        // Reset game state variables
        state.isPlayerTurn = true;
        state.gameOver = false;
        state.aiLastHit = null;
        state.aiTargetingMode = false;
        state.aiPotentialTargets = [];
        state.aiHits = [];
        buttons.playAgain.style.display = 'none'; // Hide play again button

        // Display difficulty level in game status
        const difficultyText = state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
        updateGameStatus(`Game started in ${difficultyText} mode. Your turn! Click on the enemy grid to fire.`);
        showScreen('game');
    }

    function handlePlayerAttack(event) {
        if (!state.isPlayerTurn || state.gameOver || !event.target.classList.contains('cell')) return;

        const cell = event.target;
        const row = parseInt(cell.dataset.row, 10);
        const col = parseInt(cell.dataset.col, 10);

        // Check if cell was already attacked
        const cellState = getVisualCellState(grids.ai, row, col); // Check visual state first
        if (cellState === CELL_STATE.MISS || cellState === CELL_STATE.HIT || cellState === CELL_STATE.SUNK) {
            updateGameStatus("You already fired there! Try a different spot.");
            return;
        }

        // Check AI's actual board
        const actualState = state.aiBoard[row][col];
        let message = "";

        if (actualState === CELL_STATE.SHIP) {
            state.aiBoard[row][col] = CELL_STATE.HIT; // Mark hit on internal board
            updateCellAppearance(cell, CELL_STATE.HIT, false);
            message = "HIT! ";

            // Check if ship is sunk
            const hitShip = state.aiShips.find(ship => ship.coords.some(coord => coord.r === row && coord.c === col));
            if (hitShip) {
                hitShip.hits++;
                if (hitShip.hits === hitShip.size) {
                    hitShip.sunk = true;
                    message += `You sunk their ${getShipName(hitShip.size)}! `;
                    // Mark all parts of the sunk ship visually
                    markSunkShip(grids.ai, hitShip, false);
                }
            } else {
                 console.error("Hit registered but couldn't find corresponding AI ship at", row, col);
            }

            // Check for win condition
            if (checkWinCondition(state.aiShips)) {
                gameOver(true); // Player wins
                return; // Stop turn progression
            }

        } else { // Miss
            // state.aiBoard[row][col] = CELL_STATE.MISS; // No need to mark miss on internal SHIP board
            updateCellAppearance(cell, CELL_STATE.MISS, false);
            message = "MISS!";
        }

        state.isPlayerTurn = false;
        updateGameStatus(message + " AI's turn...");
        // Add a slight delay before AI turn for better UX
        setTimeout(aiTurn, 1000);
    }

    // Helper to get visual state without modifying internal board for misses
    function getVisualCellState(gridElement, row, col) {
        const cell = gridElement.querySelector(`.cell[data-row="${row}"][data-col="${col}"]`);
        if (!cell) return null; // Should not happen
        if (cell.classList.contains('hit')) return CELL_STATE.HIT;
        if (cell.classList.contains('miss')) return CELL_STATE.MISS;
        if (cell.classList.contains('sunk')) return CELL_STATE.SUNK;
        // Could check for .ship if needed, but usually not relevant for attack logic
        return CELL_STATE.EMPTY; // Assume empty if no other state class
    }

    function aiTurn() {
        if (state.gameOver) return;

        let row, col;
        let validTarget = false;

        // Choose target based on difficulty level
        if (state.difficulty === 'normal' && (state.aiTargetingMode || state.aiLastHit)) {
            console.log("Using SMART AI targeting - Normal mode");
            console.log("Current state:", {
                targetingMode: state.aiTargetingMode,
                lastHit: state.aiLastHit,
                potentialTargets: [...state.aiPotentialTargets]
            });
            
            // Smart AI logic for normal mode
            const target = chooseSmartTarget();
            row = target.row;
            col = target.col;
            validTarget = true;
            
            console.log("AI chose target:", { row, col });
        } else {
            console.log("Using RANDOM AI targeting - " + 
                (state.difficulty === 'easy' ? "Easy mode" : "Normal mode but no hits yet"));
            
            // Easy mode or no hits yet in normal mode - use random targeting
            let attempts = 0; // Prevent infinite loops
            while (!validTarget && attempts < state.gridSize * state.gridSize) {
                row = Math.floor(Math.random() * state.gridSize);
                col = Math.floor(Math.random() * state.gridSize);

                // Check if this cell has already been hit/missed by AI
                if (!state.aiHits.some(hit => hit.row === row && hit.col === col)) {
                    validTarget = true;
                }
                attempts++;
            }

            if (!validTarget) {
                console.error("AI couldn't find a valid target!");
                // This should ideally not happen if there are still cells left
                state.isPlayerTurn = true; // Give turn back to player
                updateGameStatus("AI couldn't move. Your turn!");
                return;
            }
        }

        // Record the AI's shot
        state.aiHits.push({ row, col });

        // Process the AI attack
        const targetCellElement = grids.player.querySelector(`.cell[data-row="${row}"][data-col="${col}"]`);
        const actualState = state.playerBoard[row][col];
        let message = `AI fires at (${String.fromCharCode(65 + col)}${row + 1})... `; // e.g., A1, C5

        if (actualState === CELL_STATE.SHIP) {
            state.playerBoard[row][col] = CELL_STATE.HIT;
            updateCellAppearance(targetCellElement, CELL_STATE.HIT, true);
            message += "HIT! ";

            // Update smart AI targeting info for normal mode
            if (state.difficulty === 'normal') {
                console.log("Normal mode: updating targeting after HIT");
                
                // If this is first hit or we weren't in targeting mode, start targeting
                if (!state.aiLastHit) {
                    state.aiLastHit = { row, col };
                    state.aiTargetingMode = true;
                    // Add adjacent cells as potential targets
                    state.aiPotentialTargets = getAdjacentCells(row, col);
                    console.log("First hit! Setting up adjacent targets:", state.aiPotentialTargets);
                } else {
                    // We were already targeting, so we found a second hit in a line
                    const lastHit = state.aiLastHit;
                    state.aiLastHit = { row, col };
                    console.log("Additional hit! Previous hit was:", lastHit);
                    
                    // If we have multiple hits, prioritize shots in that direction
                    if (state.aiPotentialTargets.length > 0) {
                        // Clear existing targets and prioritize the direction of the hit
                        // Try to extrapolate the ship direction
                        state.aiPotentialTargets = [];
                        
                        const isHorizontal = row === lastHit.row;
                        if (isHorizontal) {
                            // Add cells to the left and right of the current line of hits
                            const minCol = Math.min(col, lastHit.col);
                            const maxCol = Math.max(col, lastHit.col);
                            // Try left side
                            if (minCol > 0 && !isTargetUsed(row, minCol - 1)) {
                                state.aiPotentialTargets.push({ row, col: minCol - 1 });
                            }
                            // Try right side
                            if (maxCol < state.gridSize - 1 && !isTargetUsed(row, maxCol + 1)) {
                                state.aiPotentialTargets.push({ row, col: maxCol + 1 });
                            }
                        } else {
                            // Add cells above and below the current line of hits
                            const minRow = Math.min(row, lastHit.row);
                            const maxRow = Math.max(row, lastHit.row);
                            // Try above
                            if (minRow > 0 && !isTargetUsed(minRow - 1, col)) {
                                state.aiPotentialTargets.push({ row: minRow - 1, col });
                            }
                            // Try below
                            if (maxRow < state.gridSize - 1 && !isTargetUsed(maxRow + 1, col)) {
                                state.aiPotentialTargets.push({ row: maxRow + 1, col });
                            }
                        }
                    }
                    
                    // If we ran out of potential targets, get adjacent cells to the latest hit
                    if (state.aiPotentialTargets.length === 0) {
                        state.aiPotentialTargets = getAdjacentCells(row, col);
                    }
                }
            }

            // Check if player ship is sunk
            const hitShip = state.playerShips.find(ship => ship.coords.some(coord => coord.r === row && coord.c === col));
            if (hitShip) {
                hitShip.hits++;
                if (hitShip.hits === hitShip.size) {
                    hitShip.sunk = true;
                    message += `Your ${getShipName(hitShip.size)} was sunk! `;
                    markSunkShip(grids.player, hitShip, true);
                    
                    // Reset targeting for normal mode since we sunk the ship
                    if (state.difficulty === 'normal') {
                        console.log("Ship sunk! Resetting targeting strategy.");
                        state.aiLastHit = null;
                        state.aiTargetingMode = false;
                        state.aiPotentialTargets = [];
                    }
                }
            } else {
                console.error("AI Hit registered but couldn't find corresponding player ship at", row, col);
            }

            // Check for AI win
            if (checkWinCondition(state.playerShips)) {
                gameOver(false); // AI wins
                return;
            }

        } else { // Miss
            state.playerBoard[row][col] = CELL_STATE.MISS; // Mark miss on player's internal board too
            updateCellAppearance(targetCellElement, CELL_STATE.MISS, true);
            message += "MISS!";
            
            // If we're in targeting mode and missed, remove this cell from potential targets
            if (state.difficulty === 'normal' && state.aiTargetingMode) {
                state.aiPotentialTargets = state.aiPotentialTargets.filter(
                    target => !(target.row === row && target.col === col)
                );
                
                // If no more potential targets, reset to random targeting
                if (state.aiPotentialTargets.length === 0) {
                    state.aiTargetingMode = false;
                    // Keep aiLastHit intact so we can return to targeting if needed
                }
            }
        }

        state.isPlayerTurn = true;
        updateGameStatus(message + " Your turn!");
    }

    // Helper function for smart AI targeting
    function getAdjacentCells(row, col) {
        const adjacent = [];
        // Check four directions (up, right, down, left)
        const directions = [
            { dr: -1, dc: 0 }, // up
            { dr: 0, dc: 1 },  // right
            { dr: 1, dc: 0 },  // down
            { dr: 0, dc: -1 }  // left
        ];
        
        for (const dir of directions) {
            const newRow = row + dir.dr;
            const newCol = col + dir.dc;
            
            // Check if in bounds and not previously targeted
            if (newRow >= 0 && newRow < state.gridSize && 
                newCol >= 0 && newCol < state.gridSize &&
                !isTargetUsed(newRow, newCol)) {
                adjacent.push({ row: newRow, col: newCol });
            }
        }
        
        return adjacent;
    }
    
    // Helper to check if a target has already been used
    function isTargetUsed(row, col) {
        return state.aiHits.some(hit => hit.row === row && hit.col === col);
    }
    
    // Helper to choose the next smart target
    function chooseSmartTarget() {
        // If we have potential targets, pick one (could prioritize or randomize)
        if (state.aiPotentialTargets.length > 0) {
            // Remove any potentially invalid targets (already hit)
            state.aiPotentialTargets = state.aiPotentialTargets.filter(target => 
                !isTargetUsed(target.row, target.col)
            );
            
            if (state.aiPotentialTargets.length > 0) {
                // Take the first target in the list (could randomize instead)
                return state.aiPotentialTargets.shift();
            }
        }
        
        // Fallback to random if no valid potential targets
        state.aiTargetingMode = false;
        
        // Pick random target that hasn't been tried yet
        let attempts = 0;
        while (attempts < state.gridSize * state.gridSize) {
            const row = Math.floor(Math.random() * state.gridSize);
            const col = Math.floor(Math.random() * state.gridSize);
            
            if (!isTargetUsed(row, col)) {
                return { row, col };
            }
            attempts++;
        }
        
        // This should never happen unless all cells have been attacked
        console.error("AI couldn't find any valid target!");
        return { row: 0, col: 0 }; // Fallback that will likely be invalid
    }

    function markSunkShip(gridElement, ship, isPlayerBoard) {
        ship.coords.forEach(coord => {
            const cell = gridElement.querySelector(`.cell[data-row="${coord.r}"][data-col="${coord.c}"]`);
            if (cell) {
                 updateCellAppearance(cell, CELL_STATE.SUNK, isPlayerBoard);
            }
            // Also update internal board state if necessary (though HIT should already be there)
            if (isPlayerBoard) state.playerBoard[coord.r][coord.c] = CELL_STATE.SUNK;
            else state.aiBoard[coord.r][coord.c] = CELL_STATE.SUNK;
        });
    }

    function getShipName(size) {
         // Basic names, could be more specific if needed
         switch (size) {
             case 5: return 'Carrier';
             case 4: return 'Battleship';
             case 3: return 'Cruiser/Submarine'; // Handle the two 3s
             case 2: return 'Destroyer';
             default: return `Ship (size ${size})`;
         }
     }

    function checkWinCondition(ships) {
        return ships.every(ship => ship.sunk);
    }

    function gameOver(playerWon) {
        state.gameOver = true;
        const message = playerWon ? "Congratulations! You sunk all enemy ships!" : "Game Over! The AI sunk all your ships.";
        updateGameStatus(message);
        buttons.playAgain.style.display = 'inline-block'; // Show play again button

        // Disable further interaction with AI grid
        grids.ai.style.pointerEvents = 'none';
    }

    function updateGameStatus(message) {
        statusDisplays.game.textContent = message;
    }

     // --- Visual Updates ---
    function updateCellAppearance(cellElement, cellState, isPlayerBoard) {
        if (!cellElement) return;

        // Remove previous state classes first
        cellElement.classList.remove('ship', 'hit', 'miss', 'sunk');
        // Don't remove placement hover classes here, handle separately

        switch (cellState) {
            case CELL_STATE.SHIP:
                // Only show player's own ships during placement or on their final grid
                 if (isPlayerBoard) {
                    cellElement.classList.add('ship');
                 }
                break;
            case CELL_STATE.HIT:
                cellElement.classList.add('hit');
                 // If it's the player's board, show the ship underneath the hit
                 if (isPlayerBoard) {
                     // cellElement.classList.add('ship'); // Optional: show ship color slightly
                 }
                break;
            case CELL_STATE.MISS:
                cellElement.classList.add('miss');
                break;
            case CELL_STATE.SUNK:
                cellElement.classList.add('sunk');
                 // Add hit as well for potential styling base
                 cellElement.classList.add('hit');
                 if (isPlayerBoard) {
                     // cellElement.classList.add('ship'); // Optional
                 }
                break;
            case CELL_STATE.EMPTY:
            default:
                // No class needed for empty
                break;
        }
    }

    // --- Reset Game ---
     function resetGame() {
        // Reset game state variables fully
        state.playerBoard = [];
        state.aiBoard = [];
        state.playerShips = [];
        state.aiShips = [];
        state.selectedShip = null;
        state.shipOrientation = 'horizontal';
        state.placingShip = false;
        state.shipsToPlace = [];
        state.allPlayerShipsPlaced = false;
        state.isPlayerTurn = true;
        state.gameOver = false;
        state.aiLastHit = null;
        state.aiTargetingMode = false;
        state.aiPotentialTargets = [];
        state.aiHits = [];

        // Clear grids visually (or let setup functions handle it)
        grids.placement.innerHTML = '';
        grids.player.innerHTML = '';
        grids.ai.innerHTML = '';
        grids.ai.style.pointerEvents = 'auto'; // Re-enable clicks

        // Reset status messages
        statusDisplays.placement.textContent = '';
        statusDisplays.game.textContent = '';
        buttons.playAgain.style.display = 'none';


        // Go back to the title screen
        showScreen('title');
        loadSettings(); // Re-apply grid size potentially changed
    }

    // --- Check if placement is valid including adjacency rules ---
    function isValidPlacementWithAdjacency(board, size, row, col, orientation) {
        // First check basic placement validity
        if (!isValidPlacement(board, size, row, col, orientation)) {
            return false;
        }
        
        // Now check for adjacency to other ships
        const buffer = 1; // One cell buffer around ships
        
        // Define the area to check
        const startRow = Math.max(0, row - buffer);
        const endRow = orientation === 'horizontal' 
            ? Math.min(state.gridSize - 1, row + buffer)
            : Math.min(state.gridSize - 1, row + size - 1 + buffer);
        
        const startCol = Math.max(0, col - buffer);
        const endCol = orientation === 'vertical'
            ? Math.min(state.gridSize - 1, col + buffer)
            : Math.min(state.gridSize - 1, col + size - 1 + buffer);
        
        // Check all cells in the buffer zone, excluding the actual ship placement
        for (let r = startRow; r <= endRow; r++) {
            for (let c = startCol; c <= endCol; c++) {
                // Skip checking the actual ship cells
                if (orientation === 'horizontal' && r === row && c >= col && c < col + size) {
                    continue;
                }
                if (orientation === 'vertical' && c === col && r >= row && r < row + size) {
                    continue;
                }
                
                // If we find a ship in the buffer zone, invalid placement
                if (board[r][c] === CELL_STATE.SHIP) {
                    return false;
                }
            }
        }
        
        return true; // No adjacent ships found
    }

    function randomPlayerPlacement() {
        // Reset the board and placement state
        resetPlacementState();
        
        // Rebuild the grid UI completely to clear any previous visual ships
        createGridDOM(grids.placement, state.playerBoard, true, true);
        
        // Place ships randomly
        for (let i = 0; i < state.shipSizes.length; i++) {
            const size = state.shipSizes[i];
            let placed = false;
            let attempts = 0;
            
            while (!placed && attempts < 100) {
                const orientation = Math.random() < 0.5 ? 'horizontal' : 'vertical';
                const row = Math.floor(Math.random() * state.gridSize);
                const col = Math.floor(Math.random() * state.gridSize);
                
                if (isValidPlacementWithAdjacency(state.playerBoard, size, row, col, orientation)) {
                    const shipCoords = [];
                    
                    // Place the ship
                    for (let j = 0; j < size; j++) {
                        let r = row, c = col;
                        if (orientation === 'horizontal') c += j;
                        else r += j;
                        
                        state.playerBoard[r][c] = CELL_STATE.SHIP;
                        shipCoords.push({ r, c });
                        
                        // Update UI
                        const gridCell = grids.placement.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
                        updateCellAppearance(gridCell, CELL_STATE.SHIP, true);
                    }
                    
                    // Store ship details
                    state.playerShips.push({
                        id: `p_ship_${i}`,
                        size: size,
                        coords: shipCoords,
                        hits: 0,
                        sunk: false,
                        originalIndex: i
                    });
                    
                    placed = true;
                }
                attempts++;
            }
            
            if (!placed) {
                console.error(`Failed to place ship of size ${size} after 100 attempts!`);
                alert("Error: Could not place all ships randomly. Please try again or place manually.");
                resetPlacementState();
                createGridDOM(grids.placement, state.playerBoard, true, true);
                renderShipInventory();
                return;
            }
        }
        
        // Mark all ships as placed in UI
        renderShipInventory();
        
        // Update game state
        state.allPlayerShipsPlaced = true;
        buttons.startGame.disabled = false;
        statusDisplays.placement.textContent = 'All ships placed randomly! Ready to start.';
        statusDisplays.placement.classList.remove('error');
    }

    // --- Start the application ---
    init();
});