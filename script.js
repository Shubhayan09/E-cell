// Airtable Configuration
const AIRTABLE_API_KEY = 'patw5S6fdFTgeqbRJ.1800aa371612e0f70bff66fec491e03a1c7e86183cb73fe0a319c926afb72290';
const AIRTABLE_BASE_ID = 'appJBjancs1MLK3vJ';
const AIRTABLE_TABLE_NAME = 'Stock Prices';

// Application State
let initialBudget = 1000000;
let remainingBudget = initialBudget;
let stocksList = [];
let pricesMap = {};
let positions = {};
let orders = [];
let teams = new Set();
let currentSelectedStock = '';
let nifty10Index = 10000;
let previousPrices = {};
let isManualPriceChange = false;

// Bids State
let bids = {
    offered: [],
    received: []
};

// DOM Elements
const budgetTracker = document.getElementById('budget-tracker');
const stockSelect = document.getElementById('stock-select');
const stockPrice = document.getElementById('stock-price');
const quantityInput = document.getElementById('quantity');
const totalPriceInput = document.getElementById('total-price');
const teamNumberSelect = document.getElementById('team-number');
const orderTypeSelect = document.getElementById('order-type');
const tradeForm = document.getElementById('trade-form');
const privateOrderDialog = document.getElementById('private-order-dialog');
const privateOrderForm = document.getElementById('private-order-form');
const bidTeamSelect = document.getElementById('bid-team');
const privateStockSelect = document.getElementById('private-stock');
const privatePriceInput = document.getElementById('private-price');
const privateQuantityInput = document.getElementById('private-quantity');
const privateTotalInput = document.getElementById('private-total');
const closePrivateOrderBtn = document.getElementById('close-private-order');

// Ticker Elements
const stockTicker = document.querySelector('.stock-ticker');
const niftyTicker = document.querySelector('.nifty-ticker');

// Chart Instances
let holdingsChart, pnlChart;

// Utility Functions
function formatCurrency(num) {
    return "₹" + num.toLocaleString('en-IN', {minimumFractionDigits: 2});
}

function getPLClass(value) {
    return value >= 0 ? 'positive' : 'negative';
}

// Updated Color Palette Functions
function getPieColors(n) {
    const baseColors = [
        '#E53935', '#F4511E', '#FB8C00', '#FFB300', 
        '#7CB342', '#00897B', '#039BE5', '#5E35B1',
        '#8E24AA', '#00ACC1', '#43A047', '#D81B60',
        '#3949AB', '#C0CA33', '#FDD835', '#FF7043'
    ];
    const colors = [];
    for (let i = 0; i < n; i++) {
        colors.push(baseColors[i % baseColors.length]);
    }
    return colors;
}

function getBarColors(n) {
    const baseColors = [
        '#E53935', '#F4511E', '#FB8C00', '#FFB300', 
        '#7CB342', '#00897B', '#039BE5', '#5E35B1',
        '#8E24AA', '#00ACC1', '#43A047', '#D81B60',
        '#3949AB', '#C0CA33', '#FDD835', '#FF7043'
    ];
    const colors = [];
    for (let i = 0; i < n; i++) {
        colors.push(baseColors[i % baseColors.length]);
    }
    return colors;
}

// Notification System
function showNotification(title, message) {
    const notificationContainer = document.getElementById('notification-container');
    if (!notificationContainer) return;
    
    const notification = document.createElement('div');
    notification.className = 'notification';
    
    notification.innerHTML = `
        <i class="fas fa-bell"></i>
        <div class="notification-content">
            <div class="notification-title">${title}</div>
            <div class="notification-message">${message}</div>
        </div>
    `;
    
    notificationContainer.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 6000);
}

// Ticker Functions
function updateStockTicker() {
    if (!stockTicker) {
        console.error("Stock ticker element not found");
        return;
    }

    let tickerHTML = '';
    stocksList.forEach(stock => {
        const price = pricesMap[stock] || 0;
        const prevPrice = previousPrices[stock] || price;
        const change = price - prevPrice;
        const changePercent = prevPrice ? ((change / prevPrice) * 100) : 0;
        
        tickerHTML += `
            <div class="ticker-item">
                <span class="ticker-symbol">${stock}</span>
                <span class="ticker-price">${formatCurrency(price)}</span>
                <span class="ticker-change ${change >= 0 ? 'positive' : 'negative'}">
                    ${change >= 0 ? '+' : ''}${change.toFixed(2)} (${changePercent.toFixed(2)}%)
                </span>
            </div>
        `;
        
        previousPrices[stock] = price;
    });
    stockTicker.innerHTML = tickerHTML;
}

function updateNifty10Index() {
    if (!niftyTicker || stocksList.length === 0) return;
    
    let totalPrices = 0;
    let validStocks = 0;
    
    stocksList.forEach(stock => {
        const price = pricesMap[stock];
        if (price && !isNaN(price)) {
            totalPrices += price;
            validStocks++;
        }
    });
    
    if (validStocks === 0) return;
    
    const avgPrice = totalPrices / validStocks;
    const prevNifty = nifty10Index;
    
    nifty10Index = 10000 * (avgPrice / 100);
    
    const change = nifty10Index - prevNifty;
    const changePercent = prevNifty ? ((change / prevNifty) * 100) : 0;
    
    niftyTicker.innerHTML = `
        <span class="nifty-value">${nifty10Index.toFixed(2)}</span>
        <span class="nifty-change ${change >= 0 ? 'positive' : 'negative'}">
            ${change >= 0 ? '+' : ''}${change.toFixed(2)}
        </span>
    `;
}

// Data Fetching
async function fetchStocksFromAirtable() {
    const url = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${AIRTABLE_TABLE_NAME}?fields%5B%5D=Stock&fields%5B%5D=Price`;
    try {
        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${AIRTABLE_API_KEY}` }
        });
        const data = await response.json();
        
        stocksList = [];
        pricesMap = {};
        data.records.forEach(record => {
            const stock = record.fields.Stock;
            const price = parseFloat(record.fields.Price);
            stocksList.push(stock);
            pricesMap[stock] = price;
        });
        
        return { success: true, stocksList, pricesMap };
    } catch (error) {
        console.error("Error fetching stock data:", error);
        return { success: false, error: error.message };
    }
}

// Stock Selection Management
function populateStockSelect() {
    if (!stockSelect) return;
    
    stockSelect.innerHTML = '';
    stocksList.forEach(stock => {
        const option = document.createElement('option');
        option.value = stock;
        option.textContent = stock;
        stockSelect.appendChild(option);
    });
    
    if (privateStockSelect) {
        privateStockSelect.innerHTML = stockSelect.innerHTML;
    }
    
    if (currentSelectedStock && stocksList.includes(currentSelectedStock)) {
        stockSelect.value = currentSelectedStock;
    } else if (stocksList.length > 0) {
        currentSelectedStock = stocksList[0];
        stockSelect.value = currentSelectedStock;
    }
    
    updatePriceInput();
}

function updatePriceInput() {
    if (!stockSelect || !stockPrice) return;
    
    currentSelectedStock = stockSelect.value;
    const price = pricesMap[currentSelectedStock] || 0;
    stockPrice.value = price;
    calculateTotal();
}

function calculateTotal() {
    if (!stockPrice || !quantityInput || !totalPriceInput) return;
    
    const price = parseFloat(stockPrice.value) || 0;
    const qty = parseInt(quantityInput.value) || 0;
    totalPriceInput.value = (price * qty).toFixed(2);
}

function calculatePrivateTotal() {
    if (!privatePriceInput || !privateQuantityInput || !privateTotalInput) return;
    
    const price = parseFloat(privatePriceInput.value) || 0;
    const qty = parseInt(privateQuantityInput.value) || 0;
    privateTotalInput.value = (price * qty).toFixed(2);
}

// Trading Functions
function handleTradeSubmission(e) {
    e.preventDefault();
    
    if (!teamNumberSelect || !stockSelect || !stockPrice || !quantityInput) return;
    
    const team = teamNumberSelect.value;
    const stock = stockSelect.value;
    const price = parseFloat(stockPrice.value);
    const qty = parseInt(quantityInput.value);
    const total = price * qty;
    const status = document.querySelector('input[name="action"]:checked')?.value;
    const orderType = orderTypeSelect.value;

    if (!team || !stock || !qty || price <= 0 || !status) {
        alert("Please fill all fields with valid values");
        return;
    }

    teams.add(team);

    if (status === "Buy" && remainingBudget < total) {
        alert("You have exceeded your budget!");
        return;
    }

    if (!positions[stock]) {
        positions[stock] = { qty: 0, buyLots: [], realizedPL: 0, unrealizedPL: 0 };
    }
    
    const position = positions[stock];
    
    if (status === "Buy") {
        position.buyLots.push({ qty, price });
        position.qty += qty;
        remainingBudget -= total;
    } else {
        if (position.qty < qty) {
            alert(`Insufficient holdings to sell. You currently own ${position.qty} units of ${stock}.`);
            return;
        }
        
        let qtyToSell = qty;
        let costBasis = 0;
        
        // FIFO method
        while (qtyToSell > 0 && position.buyLots.length > 0) {
            const firstLot = position.buyLots[0];
            
            if (firstLot.qty <= qtyToSell) {
                costBasis += firstLot.qty * firstLot.price;
                qtyToSell -= firstLot.qty;
                position.buyLots.shift();
            } else {
                costBasis += qtyToSell * firstLot.price;
                firstLot.qty -= qtyToSell;
                qtyToSell = 0;
            }
        }
        
        position.qty -= qty;
        const realizedPL = (price * qty) - costBasis;
        position.realizedPL += realizedPL;
        remainingBudget += total;
    }

    orders.push({
        team, 
        stock, 
        price, 
        qty, 
        total, 
        status, 
        time: new Date().toLocaleString(),
        type: "Market"
    });

    if (quantityInput) quantityInput.value = '';
    calculateTotal();

    updateBudget();
    renderPositionsTable();
    renderOrdersTable();
    renderCharts();
    updateStockTicker();
    updateNifty10Index();
    
    const updateTimeElement = document.getElementById('update-time');
    if (updateTimeElement) {
        updateTimeElement.textContent = new Date().toLocaleTimeString();
    }
}

function handlePrivateOrderSubmission(e) {
    e.preventDefault();
    
    const team = bidTeamSelect.value;
    const stock = privateStockSelect.value;
    const price = parseFloat(privatePriceInput.value);
    const qty = parseInt(privateQuantityInput.value);
    const total = price * qty;
    const action = document.querySelector('input[name="private-action"]:checked')?.value;
    
    if (!team || !stock || !qty || price <= 0 || !action) {
        alert("Please fill all fields with valid values");
        return;
    }
    
    const bid = {
        team,
        stock,
        price,
        quantity: qty,
        total,
        action,
        status: "Pending",
        time: new Date().toLocaleString()
    };
    
    bids.offered.push(bid);
    
    bids.received.push({
        ...bid,
        team: teamNumberSelect?.value || "Your Team"
    });
    
    privateOrderDialog.classList.remove('active');
    privatePriceInput.value = '';
    privateQuantityInput.value = '';
    isManualPriceChange = false;
    
    renderBidsTables();
    
    showNotification("Bid Placed", `Placed ${action} bid for ${stock} with ${team} for ${formatCurrency(total)}`);
    
    const updateTimeElement = document.getElementById('update-time');
    if (updateTimeElement) {
        updateTimeElement.textContent = new Date().toLocaleTimeString();
    }
}

// Bids Management
function renderBidsTables() {
    renderOfferedBidsTable();
    renderReceivedBidsTable();
}

function renderOfferedBidsTable() {
    const container = document.getElementById('offered-bids-table-container');
    if (!container) return;
    
    if (bids.offered.length === 0) {
        container.innerHTML = '<p>No bids offered yet.</p>';
        return;
    }
    
    let html = `<table class="bids-table">
        <thead>
            <tr>
                <th>Team</th>
                <th>Stock</th>
                <th>Action</th>
                <th>Price</th>
                <th>Quantity</th>
                <th>Total</th>
                <th>Status</th>
            </tr>
        </thead>
        <tbody>`;
    
    bids.offered.forEach(bid => {
        html += `<tr>
            <td>${bid.team}</td>
            <td>${bid.stock}</td>
            <td>${bid.action}</td>
            <td>${formatCurrency(bid.price)}</td>
            <td>${bid.quantity}</td>
            <td>${formatCurrency(bid.total)}</td>
            <td><span class="bid-status ${bid.status.toLowerCase()}">${bid.status}</span></td>
        </tr>`;
    });
    
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function renderReceivedBidsTable() {
    const container = document.getElementById('received-bids-table-container');
    if (!container) return;
    
    if (bids.received.length === 0) {
        container.innerHTML = '<p>No bids received yet.</p>';
        return;
    }
    
    let html = `<table class="bids-table">
        <thead>
            <tr>
                <th>Team</th>
                <th>Stock</th>
                <th>Action</th>
                <th>Price</th>
                <th>Quantity</th>
                <th>Total</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>`;
    
    bids.received.forEach((bid, index) => {
        html += `<tr>
            <td>${bid.team}</td>
            <td>${bid.stock}</td>
            <td>${bid.action}</td>
            <td>${formatCurrency(bid.price)}</td>
            <td>${bid.quantity}</td>
            <td>${formatCurrency(bid.total)}</td>
            <td>
                <button class="bid-action-btn bid-accept" data-index="${index}">Accept</button>
                <button class="bid-action-btn bid-decline" data-index="${index}">Decline</button>
            </td>
        </tr>`;
    });
    
    html += `</tbody></table>`;
    container.innerHTML = html;
    
    document.querySelectorAll('.bid-accept').forEach(btn => {
        btn.addEventListener('click', handleBidAccept);
    });
    
    document.querySelectorAll('.bid-decline').forEach(btn => {
        btn.addEventListener('click', handleBidDecline);
    });
}

function handleBidAccept(e) {
    const bidIndex = parseInt(e.target.getAttribute('data-index'));
    const bid = bids.received[bidIndex];
    
    if (!bid) return;
    
    bid.status = 'Accepted';
    
    const offeringTeamBid = bids.offered.find(b => 
        b.team === bid.team && 
        b.stock === bid.stock && 
        b.price === bid.price && 
        b.quantity === bid.quantity
    );
    
    if (offeringTeamBid) {
        offeringTeamBid.status = 'Accepted';
    }

    // Add to orders history
    orders.push({
        team: bid.team,
        stock: bid.stock,
        price: bid.price,
        qty: bid.quantity,
        total: bid.total,
        status: bid.action,
        time: new Date().toLocaleString(),
        type: "Private"
    });

    if (bid.action === 'Buy') {
        // For Buy bids from other teams (you're selling to them)
        if (!positions[bid.stock] || positions[bid.stock].qty < bid.quantity) {
            alert("Insufficient holdings to accept this buy bid!");
            return;
        }

        remainingBudget -= bid.total;
        
        if (!positions[bid.stock]) {
            positions[bid.stock] = { qty: 0, buyLots: [], realizedPL: 0 };
        }
        
        const position = positions[bid.stock];
        position.qty += bid.quantity;
        position.buyLots.push({ qty: bid.quantity, price: bid.price });
        
    } else {
        // For Sell bids from other teams (you're buying from them)
        if (remainingBudget < bid.total) {
            alert("Insufficient budget to accept this sell bid!");
            return;
        }
         remainingBudget += bid.total;
        
        const position = positions[bid.stock];
        let qtyToSell = bid.quantity;
        let costBasis = 0;
        
        // FIFO method - same as market orders
        while (qtyToSell > 0 && position.buyLots.length > 0) {
            const firstLot = position.buyLots[0];
            
            if (firstLot.qty <= qtyToSell) {
                costBasis += firstLot.qty * firstLot.price;
                qtyToSell -= firstLot.qty;
                position.buyLots.shift();
            } else {
                costBasis += qtyToSell * firstLot.price;
                firstLot.qty -= qtyToSell;
                qtyToSell = 0;
            }
        }
        
        position.qty -= bid.quantity;
        const realizedPL = (bid.price * bid.quantity) - costBasis;
        position.realizedPL += realizedPL; // Add to existing realized P&L
        
        // Unrealized P&L will be calculated based on current price in renderPositionsTable
    }

    bids.received.splice(bidIndex, 1);
    
    updateBudget();
    renderPositionsTable();
    renderBidsTables();
    renderCharts();
    
    showNotification("Bid Accepted", `You accepted ${bid.team}'s ${bid.action} bid for ${bid.stock}`);
}

function handleBidDecline(e) {
    const bidIndex = parseInt(e.target.getAttribute('data-index'));
    const bid = bids.received[bidIndex];
    
    if (!bid) return;
    
    const offeringTeamBid = bids.offered.find(b => 
        b.team === bid.team && 
        b.stock === bid.stock && 
        b.price === bid.price && 
        b.quantity === bid.quantity
    );
    
    if (offeringTeamBid) {
        offeringTeamBid.status = 'Declined';
    }
    
    bids.received.splice(bidIndex, 1);
    
    renderBidsTables();
    
    showNotification("Bid Declined", `You declined ${bid.team}'s ${bid.action} bid for ${bid.stock}`);
}

// UI Rendering
function updateBudget() {
    if (!budgetTracker) return;
    
    const budgetElement = budgetTracker.querySelector('span');
    if (budgetElement) {
        budgetElement.textContent = formatCurrency(remainingBudget);
    }
}

function renderPositionsTable() {
    const container = document.getElementById('positions-table-container');
    if (!container) return;
    
    let html = `<table>
        <thead>
            <tr>
                <th>Stock</th>
                <th>Quantity</th>
                <th>Current Price</th>
                <th>Invested Value</th>
                <th>Current Value</th>
                <th>Unrealized P&L</th>
                <th>Realized P&L</th>
            </tr>
        </thead>
        <tbody>`;
    
    let totalInvested = 0;
    let totalCurrent = 0;
    let totalUnrealized = 0;
    let totalRealized = 0;
    
    stocksList.forEach(stock => {
        const position = positions[stock] || { qty: 0, buyLots: [], realizedPL: 0 };
        const currentPrice = pricesMap[stock] || 0;
        
        const investedValue = position.buyLots.reduce((sum, lot) => sum + (lot.qty * lot.price), 0);
        const currentValue = position.qty * currentPrice;
        const unrealizedPL = currentValue - investedValue;
        
        totalInvested += investedValue;
        totalCurrent += currentValue;
        totalUnrealized += unrealizedPL;
        totalRealized += position.realizedPL;
        
        if (position.qty > 0 || position.realizedPL !== 0) {
            html += `<tr>
                <td>${stock}</td>
                <td>${position.qty}</td>
                <td>${formatCurrency(currentPrice)}</td>
                <td>${formatCurrency(investedValue)}</td>
                <td>${formatCurrency(currentValue)}</td>
                <td class="${getPLClass(unrealizedPL)}">${formatCurrency(unrealizedPL)}</td>
                <td class="${getPLClass(position.realizedPL)}">${formatCurrency(position.realizedPL)}</td>
            </tr>`;
        }
    });
    
    const totalPL = totalUnrealized + totalRealized;
    const plClass = totalPL > 0 ? 'profit' : totalPL < 0 ? 'loss' : '';
    
    html += `<tr class="total-row ${plClass}">
        <td colspan="3">Total</td>
        <td>${formatCurrency(totalInvested)}</td>
        <td>${formatCurrency(totalCurrent)}</td>
        <td class="${getPLClass(totalUnrealized)}">${formatCurrency(totalUnrealized)}</td>
        <td class="${getPLClass(totalRealized)}">${formatCurrency(totalRealized)}</td>
    </tr></tbody></table>`;
    
    container.innerHTML = html;
}

function renderOrdersTable() {
    const container = document.getElementById('orders-table-container');
    if (!container) return;
    
    let html = `<table>
        <thead>
            <tr>
                <th>Team</th>
                <th>Stock</th>
                <th>Price</th>
                <th>Qty</th>
                <th>Total</th>
                <th>Status</th>
                <th>Type</th>
                <th>Time</th>
            </tr>
        </thead>
        <tbody>`;
    
    orders.forEach(order => {
        html += `<tr>
            <td>${order.team}</td>
            <td>${order.stock}</td>
            <td>${formatCurrency(order.price)}</td>
            <td>${order.qty}</td>
            <td>${formatCurrency(order.total)}</td>
            <td>${order.status}</td>
            <td>${order.type}</td>
            <td>${order.time}</td>
        </tr>`;
    });
    
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function renderCharts() {
    // Holdings Chart (Pie Chart)
    const holdingsLabels = [];
    const holdingsData = [];
    
    // First gather all stocks with positions
    stocksList.forEach(stock => {
        const position = positions[stock] || { qty: 0 };
        if (position.qty > 0) {
            holdingsLabels.push(stock);
            holdingsData.push(position.qty * (pricesMap[stock] || 0));
        }
    });
    
    const holdingsCtx = document.getElementById('holdings-chart')?.getContext('2d');
    if (holdingsCtx) {
        // Destroy previous chart if it exists
        if (holdingsChart) {
            holdingsChart.destroy();
        }
        
        holdingsChart = new Chart(holdingsCtx, {
            type: 'pie',
            data: {
                labels: holdingsLabels,
                datasets: [{
                    label: "Holdings Value",
                    data: holdingsData,
                    backgroundColor: getPieColors(holdingsLabels.length),
                    borderWidth: 1,
                    borderColor: '#fff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            padding: 20,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            font: {
                                size: 12
                            }
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const label = context.label || '';
                                const value = context.raw || 0;
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = Math.round((value / total) * 100);
                                return `${label}: ${formatCurrency(value)} (${percentage}%)`;
                            }
                        }
                    }
                },
                cutout: '60%',
                animation: {
                    animateScale: true,
                    animateRotate: true
                }
            }
        });
    }
    
    // P&L Chart (Bar Chart)
    const pnlLabels = [];
    const pnlData = [];
    
    stocksList.forEach(stock => {
        const position = positions[stock] || { qty: 0, buyLots: [], realizedPL: 0 };
        const currentPrice = pricesMap[stock] || 0;
        
        const investedValue = position.buyLots.reduce((sum, lot) => sum + (lot.qty * lot.price), 0);
        const currentValue = position.qty * currentPrice;
        const unrealizedPL = currentValue - investedValue;
        const totalPL = position.realizedPL + unrealizedPL;
        
        if (position.qty > 0 || position.realizedPL !== 0) {
            pnlLabels.push(stock);
            pnlData.push(totalPL);
        }
    });
    
    const pnlCtx = document.getElementById('pnl-chart')?.getContext('2d');
    if (pnlCtx) {
        // Destroy previous chart if it exists
        if (pnlChart) {
            pnlChart.destroy();
        }
        
        pnlChart = new Chart(pnlCtx, {
            type: 'bar',
            data: {
                labels: pnlLabels,
                datasets: [{
                    label: "Profit & Loss",
                    data: pnlData,
                    backgroundColor: getBarColors(pnlLabels.length),
                    borderWidth: 1,
                    borderColor: '#fff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const label = context.dataset.label || '';
                                const value = context.raw || 0;
                                return `${label}: ${formatCurrency(value)}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)',
                            drawBorder: false
                        },
                        ticks: {
                            callback: function(value) {
                                return formatCurrency(value);
                            }
                        }
                    },
                    x: {
                        grid: {
                            display: false,
                            drawBorder: false
                        }
                    }
                },
                animation: {
                    duration: 1000
                }
            }
        });
    }
}

// Tab Switching
document.querySelectorAll('nav li.tab').forEach(tab => {
    tab.addEventListener('click', function() {
        document.querySelectorAll('nav li.tab').forEach(t => t.classList.remove('active'));
        this.classList.add('active');
        
        const tabToShow = this.getAttribute('data-tab');
        
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.classList.remove('active');
        });
        
        const paneToShow = document.getElementById(`${tabToShow}-tab`);
        if (paneToShow) {
            paneToShow.classList.add('active');
        }
    });
});

// Trade Action Toggle
document.querySelectorAll('input[name="action"]').forEach(radio => {
    radio.addEventListener('change', function() {
        const submitBtn = document.querySelector('.submit-trade');
        if (submitBtn) {
            if (this.value === 'Buy') {
                submitBtn.className = 'submit-trade buy';
                submitBtn.innerHTML = '<i class="fas fa-arrow-up"></i> Place Order';
            } else {
                submitBtn.className = 'submit-trade sell';
                submitBtn.innerHTML = '<i class="fas fa-arrow-down"></i> Place Order';
            }
        }
    });
});

// Private Order Action Toggle
document.querySelectorAll('input[name="private-action"]').forEach(radio => {
    radio.addEventListener('change', function() {
        const submitBtn = document.querySelector('#private-order-form .submit-btn');
        if (submitBtn) {
            if (this.value === 'Buy') {
                submitBtn.style.backgroundColor = 'var(--buy-color)';
            } else {
                submitBtn.style.backgroundColor = 'var(--sell-color)';
            }
        }
    });
});

// Order Type Change Handler
orderTypeSelect?.addEventListener('change', function() {
    if (this.value === 'private') {
        showPrivateOrderDialog();
    }
});

function showPrivateOrderDialog() {
    if (!privateOrderDialog || !privateStockSelect) return;
    
    isManualPriceChange = false;
    privateStockSelect.value = stockSelect.value;
    currentSelectedStock = stockSelect.value;
    
    if (currentSelectedStock) {
        privatePriceInput.value = pricesMap[currentSelectedStock] || 0;
    }
    
    privateQuantityInput.value = quantityInput.value || '';
    calculatePrivateTotal();
    
    const mainAction = document.querySelector('input[name="action"]:checked')?.value;
    if (mainAction) {
        document.getElementById(`private-${mainAction.toLowerCase()}-action`).checked = true;
    }
    
    privateOrderDialog.classList.add('active');
}

// Private Stock Select Change Handler
privateStockSelect?.addEventListener('change', function() {
    const stock = this.value;
    currentSelectedStock = stock;
    
    if (!isManualPriceChange && stock) {
        const price = pricesMap[stock] || 0;
        privatePriceInput.value = price;
    }
    calculatePrivateTotal();
});

// Private Price Input Handler
privatePriceInput?.addEventListener('input', function() {
    isManualPriceChange = true;
    calculatePrivateTotal();
});

// Private Quantity Input Handler
privateQuantityInput?.addEventListener('input', function() {
    calculatePrivateTotal();
});

// Periodic Data Refresh
async function periodicUpdate() {
    try {
        const { success } = await fetchStocksFromAirtable();
        if (success) {
            populateStockSelect();
            updatePriceInput();
            renderPositionsTable();
            renderOrdersTable();
            renderBidsTables();
            renderCharts();
            updateStockTicker();
            updateNifty10Index();
        }
    } catch (error) {
        console.error("Error during periodic update:", error);
    }
    
    setTimeout(periodicUpdate, 5000);
}

// Team Name Tracking
teamNumberSelect?.addEventListener('change', function() {
    const team = this.value;
    if (team) {
        teams.add(team);
    }
});

// Event Listeners
tradeForm?.addEventListener('submit', handleTradeSubmission);
stockSelect?.addEventListener('change', updatePriceInput);
quantityInput?.addEventListener('input', calculateTotal);
closePrivateOrderBtn?.addEventListener('click', () => {
    privateOrderDialog.classList.remove('active');
    isManualPriceChange = false;
});
privateOrderForm?.addEventListener('submit', handlePrivateOrderSubmission);

// Initialize Application
async function initializeApp() {
    try {
        await fetchStocksFromAirtable();
        
        populateStockSelect();
        updatePriceInput();
        updateBudget();
        renderPositionsTable();
        renderOrdersTable();
        renderBidsTables();
        renderCharts();
        updateStockTicker();
        updateNifty10Index();
        
        if (teamNumberSelect?.value) {
            teams.add(teamNumberSelect.value);
        }
        
        periodicUpdate();
    } catch (error) {
        console.error("Failed to initialize application:", error);
        alert("Failed to initialize application. Please check console for details.");
    }
}

// Start the application
document.addEventListener('DOMContentLoaded', initializeApp);