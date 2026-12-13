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

var SVG_NS = "http://www.w3.org/2000/svg";
var FORECAST_STEPS = 8;      // 8 x 3h = 24h
var CHART_W = 760;
var CHART_BASE_Y = 230;      // x-axis / bottom of the rain bars
var CHART_RAIN_H = 105;      // bar height for 100% rain probability
var CHART_TEMP_TOP = 40;     // y of the highest temperature
var CHART_TEMP_BOTTOM = 190; // y of the lowest temperature

function svg_el(name, attrs, text) {
    var el = document.createElementNS(SVG_NS, name);
    for (var key in attrs) {
        if (attrs.hasOwnProperty(key)) {
            el.setAttribute(key, attrs[key]);
        }
    }
    if (text !== undefined) {
        el.appendChild(document.createTextNode(text));
    }
    return el;
}

function draw_forecast(data) {
    var svg = document.getElementById("forecast_chart");
    var icons = $("#forecast_icons");
    while (svg.firstChild) {
        svg.removeChild(svg.firstChild);
    }
    icons.empty();

    var steps = data.list.slice(0, FORECAST_STEPS);
    var slot = CHART_W / steps.length;

    var tmin = Infinity, tmax = -Infinity, i;
    for (i = 0; i < steps.length; i++) {
        tmin = Math.min(tmin, steps[i].main.temp);
        tmax = Math.max(tmax, steps[i].main.temp);
    }
    var trange = (tmax - tmin) || 1;

    var points = [];
    var markers = [];
    for (i = 0; i < steps.length; i++) {
        var entry = steps[i];
        var cx = slot * i + slot / 2;
        var rain = Math.max(0, Math.min(1, entry.pop || 0));
        var bar_h = rain * CHART_RAIN_H;
        var ty = CHART_TEMP_TOP + (tmax - entry.main.temp) / trange * (CHART_TEMP_BOTTOM - CHART_TEMP_TOP);

        // rain bar (drawn first so the temperature line stays on top)
        if (bar_h > 0) {
            svg.appendChild(svg_el("rect", {
                x: slot * i + 8, y: CHART_BASE_Y - bar_h,
                width: slot - 16, height: bar_h, fill: "#bbbbbb"
            }));
        }

        points.push(cx + "," + ty);
        markers.push(svg_el("circle", { cx: cx, cy: ty, r: 6, fill: "#000000" }));
        markers.push(svg_el("text", {
            x: cx, y: ty - 14, "text-anchor": "middle",
            "font-size": 28, "font-family": "sans-serif", fill: "#000000"
        }, entry.main.temp.toFixed(0) + "°"));

        // x-axis: hour, rain probability
        svg.appendChild(svg_el("text", {
            x: cx, y: CHART_BASE_Y + 38, "text-anchor": "middle",
            "font-size": 30, "font-family": "sans-serif", fill: "#000000"
        }, new Date((entry.dt + data.city.timezone) * 1000).getUTCHours() + ""));
        svg.appendChild(svg_el("text", {
            x: cx, y: CHART_BASE_Y + 76, "text-anchor": "middle",
            "font-size": 24, "font-family": "sans-serif", fill: "#555555"
        }, (rain * 100).toFixed(0) + "%"));

        // icon above the chart
        var is_night = entry.sys && entry.sys.pod === "n";
        icons.append($("<i></i>").attr("class", "wi wi-owm-" + (is_night ? "night-" : "day-") + entry.weather[0].id));
    }

    svg.appendChild(svg_el("line", {
        x1: 0, y1: CHART_BASE_Y, x2: CHART_W, y2: CHART_BASE_Y,
        stroke: "#000000", "stroke-width": 2
    }));
    svg.appendChild(svg_el("polyline", {
        points: points.join(" "), fill: "none", stroke: "#000000", "stroke-width": 4
    }));
    for (i = 0; i < markers.length; i++) {
        svg.appendChild(markers[i]);
    }
}

function update() {
    $.ajax({
        type: "GET",
        cache: false,
        url: API_BASE + "weather" + API_PARAMS
    }).done(function (data) {
        $("#current_temperature").text(data.main.temp.toFixed(1) + "°C");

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
        draw_forecast(data);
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
