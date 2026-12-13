var API_BASE = "https://api.openweathermap.org/data/2.5/";
var API_PARAMS = "?zip=50737,DE&appid=02ee4bca37e17064be5008c73ff486ce&lang=de&units=metric";

function pad(n) {
    return n < 10 ? "0" + n : "" + n;
}

// Format a unix timestamp (seconds) as H:MM in the location's timezone (offset in seconds).
function format_time(timestamp, timezone) {
    var d = new Date((timestamp + timezone) * 1000);
    return d.getUTCHours() + ":" + pad(d.getUTCMinutes());
}

var FORECAST_STEPS = 8;      // 8 x 3h = 24h
// Chart geometry in canvas pixels; the canvas is scaled to the page width by CSS.
var CHART_W = 760;
var CHART_H = 320;
var CHART_BASE_Y = 230;      // x-axis / bottom of the rain bars
var CHART_RAIN_H = 105;      // bar height for 100% rain probability
var CHART_TEMP_TOP = 40;     // y of the highest temperature
var CHART_TEMP_BOTTOM = 190; // y of the lowest temperature

var CANVAS_FUNCS = ["fillRect", "beginPath", "moveTo", "lineTo", "stroke", "arc", "fill", "fillText"];

// Names of canvas functions this browser lacks (for the on-screen error message).
function missing_canvas_funcs() {
    var canvas = document.getElementById("forecast_chart");
    if (typeof canvas.getContext !== "function") {
        return ["getContext"];
    }
    var ctx = canvas.getContext("2d");
    var missing = [];
    for (var i = 0; i < CANVAS_FUNCS.length; i++) {
        if (typeof ctx[CANVAS_FUNCS[i]] !== "function") {
            missing.push(CANVAS_FUNCS[i]);
        }
    }
    return missing;
}

// Plain DOM helpers (jQuery's DOM insertion fails on the old Kindle browser).
function clear_children(el) {
    while (el.firstChild) {
        el.removeChild(el.firstChild);
    }
}

var draw_stage = "";  // last drawing step, shown in the on-screen error message

function draw_forecast_icons(steps) {
    var icons = document.getElementById("forecast_icons");
    clear_children(icons);
    for (var i = 0; i < steps.length; i++) {
        var is_night = steps[i].sys && steps[i].sys.pod === "n";
        var icon = document.createElement("i");
        icon.className = "wi wi-owm-" + (is_night ? "night-" : "day-") + steps[i].weather[0].id;
        icons.appendChild(icon);
    }
}

function draw_forecast_chart(steps, timezone) {
    draw_stage = "canvas";
    var canvas = document.getElementById("forecast_chart");
    canvas.width = CHART_W;   // setting the size also clears the canvas
    canvas.height = CHART_H;
    var ctx = canvas.getContext("2d");
    var slot = CHART_W / steps.length;
    var i, x, y;

    // Text: canvas fillText if available, otherwise HTML labels positioned over the canvas.
    var labels = document.getElementById("forecast_labels");
    clear_children(labels);
    var use_fill_text = typeof ctx.fillText === "function";
    var scale = canvas.offsetWidth / CHART_W || 1;
    function label(text, lx, ly, size, color, halo) {
        if (use_fill_text) {
            ctx.font = size + "px sans-serif";
            if (halo && typeof ctx.strokeText === "function") {
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 6;
                ctx.strokeText(text, lx, ly);
            }
            ctx.fillStyle = color;
            ctx.fillText(text, lx, ly);
        } else {
            var div = document.createElement("div");
            var span = document.createElement("span");
            span.appendChild(document.createTextNode(text));
            if (halo) {
                span.style.backgroundColor = "#ffffff";  // readable over black rain bars
            }
            div.appendChild(span);
            div.style.left = Math.round((lx - slot / 2) * scale) + "px";
            div.style.top = Math.round((ly - size) * scale) + "px";
            div.style.width = Math.round(slot * scale) + "px";
            div.style.fontSize = Math.round(size * scale) + "px";
            div.style.lineHeight = Math.round(size * 1.2 * scale) + "px";
            div.style.color = color;
            labels.appendChild(div);
        }
    }

    var tmin = Infinity, tmax = -Infinity;
    for (i = 0; i < steps.length; i++) {
        tmin = Math.min(tmin, steps[i].main.temp);
        tmax = Math.max(tmax, steps[i].main.temp);
    }
    var trange = (tmax - tmin) || 1;

    function cx(i) {
        return slot * i + slot / 2;
    }
    function ty(i) {
        return CHART_TEMP_TOP + (tmax - steps[i].main.temp) / trange * (CHART_TEMP_BOTTOM - CHART_TEMP_TOP);
    }
    function rain(i) {
        return Math.max(0, Math.min(1, steps[i].pop || 0));
    }

    // rain bars (first, so the temperature line stays on top)
    ctx.fillStyle = "#000000";
    for (i = 0; i < steps.length; i++) {
        var bar_h = rain(i) * CHART_RAIN_H;
        if (bar_h > 0) {
            ctx.fillRect(slot * i + 8, CHART_BASE_Y - bar_h, slot - 16, bar_h);
        }
    }

    // x-axis
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, CHART_BASE_Y - 1, CHART_W, 2);

    // temperature line: white halo first so it stays visible over the black rain bars
    var pass, widths = [12, 4], colors = ["#ffffff", "#000000"];
    for (pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = colors[pass];
        ctx.lineWidth = widths[pass];
        ctx.beginPath();
        for (i = 0; i < steps.length; i++) {
            if (i === 0) {
                ctx.moveTo(cx(i), ty(i));
            } else {
                ctx.lineTo(cx(i), ty(i));
            }
        }
        ctx.stroke();
    }

    // points, temperature labels, hour and rain labels
    ctx.textAlign = "center";
    for (i = 0; i < steps.length; i++) {
        x = cx(i);
        y = ty(i);

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2, false);
        ctx.fill();
        ctx.fillStyle = "#000000";
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2, false);
        ctx.fill();

        label(steps[i].main.temp.toFixed(0) + "°", x, y - 14, 28, "#000000", true);
        label(new Date((steps[i].dt + timezone) * 1000).getUTCHours() + "", x, CHART_BASE_Y + 38, 30, "#000000");
        label((rain(i) * 100).toFixed(0) + "%", x, CHART_BASE_Y + 76, 24, "#000000");
    }
}

function draw_forecast(data) {
    var steps = data.list.slice(0, FORECAST_STEPS);
    draw_stage = "icons";
    draw_forecast_icons(steps);
    draw_forecast_chart(steps, data.city.timezone);
}

function update() {
    $.ajax({
        type: "GET",
        cache: false,
        url: API_BASE + "weather" + API_PARAMS
    }).done(function (data) {
        $("#current_temperature").text(data.main.temp.toFixed(1) + "°C");
        $("#last_update").text("(" + format_time(data.dt, data.timezone) + ")");

        var is_night = data.dt < data.sys.sunrise || data.dt > data.sys.sunset;
        $("#current_icon").attr("class", "wi wi-owm-" + (is_night ? "night-" : "day-") + data.weather[0].id);

        var wind_text = (data.wind.speed * 3.6).toFixed(1) + "km/h";
        if (typeof data.wind.deg === "number") {
            wind_text += " (" + get_wind_direction(data.wind.deg) + ")";
        }
        $("#current_wind").text(wind_text);

        $("#sunrise").text(format_time(data.sys.sunrise, data.timezone));
        $("#sunset").text(format_time(data.sys.sunset, data.timezone));

        var daylight_min_total = Math.floor((data.sys.sunset - data.sys.sunrise) / 60);
        $("#daylight").text(Math.floor(daylight_min_total / 60) + "h " + (daylight_min_total % 60) + "min");
    }).fail(function () {
        $("#current_temperature").text("Keine Daten");
    });

    $.ajax({
        type: "GET",
        cache: false,
        url: API_BASE + "forecast" + API_PARAMS
    }).done(function (data) {
        $("#forecast_status").text("");
        try {
            draw_forecast(data);
        } catch (e) {
            // No console on the Kindle: show the error, line and missing canvas functions on the page.
            var msg = "Fehler (" + draw_stage + "): " + e.message;
            if (e.line) {
                msg += " (Zeile " + e.line + ")";
            }
            try {
                var missing = missing_canvas_funcs();
                if (missing.length) {
                    msg += " fehlt: " + missing.join(", ");
                }
            } catch (e2) {
                msg += " (Canvas-Test fehlgeschlagen)";
            }
            $("#forecast_status").text(msg);
        }
    }).fail(function () {
        $("#forecast_status").text("Keine Daten");
    });

    var h = new Date().getHours();
    if (h >= 6 && h < 23) {
        setTimeout(update, 1000 * 60 * 10);
    } else {
        setTimeout(update, 1000 * 60 * 60);
    }
}
