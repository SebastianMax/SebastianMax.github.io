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
        for (var i = 0; i < 3; i++) {
            var entry = data.list[i];
            var n = i + 1;
            var is_night = entry.sys && entry.sys.pod === "n";
            $("#prediction_time_" + n).text(format_time(entry.dt, data.city.timezone) + " Uhr");
            $("#prediction_" + n).text(entry.main.temp.toFixed(0) + "°C");
            $("#prediction_icon_" + n).attr("class", "wi wi-owm-" + (is_night ? "night-" : "day-") + entry.weather[0].id);
            $("#prediction_rain_" + n).text((entry.pop * 100).toFixed(0) + "%");
        }
    }).fail(function () {
        $("#prediction_1, #prediction_2, #prediction_3").text("Keine Daten");
    });

    var h = new Date().getHours();
    if (h >= 6 && h < 23) {
        setTimeout(update, 1000 * 60 * 10);
    } else {
        setTimeout(update, 1000 * 60 * 60);
    }
}
