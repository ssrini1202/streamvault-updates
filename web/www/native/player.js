// Read by the app and run in the site's page. Updatable without a reinstall.
(function(){var big=false;document.querySelectorAll('iframe,video').forEach(function(e){var r=e.getBoundingClientRect();if(r.width>=innerWidth*0.6&&r.height>=150)big=true;});var play=false;try{play=JSON.parse(window.__sv.scan()).play;}catch(e){}return big&&!play;})()
