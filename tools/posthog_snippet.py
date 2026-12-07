"""PostHog-besöksstatistik för JFA:s GitHub-sidor.
Cookielöst (persistence: memory), anonymiserade IP, ingen inspelning och inga formulärvärden.
Lägg in med inject(html) – körs automatiskt av sync-skripten. Idempotent."""
import re, sys, pathlib
KEY = "phc_qN7oz3Q6fRPVumRLajSWooPhNGCB8VWRukbPyAk364c9"
MARK = "<!--jfa-posthog-->"
SNIPPET = MARK + """<script>
!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init('""" + KEY + """',{api_host:'https://eu.i.posthog.com',persistence:'memory',person_profiles:'identified_only',disable_session_recording:true,autocapture:{dom_event_allowlist:['click'],element_allowlist:['a','button']},mask_all_text:false,mask_all_element_attributes:true,capture_pageview:true,capture_pageleave:true});
</script>"""
def inject(h: str) -> str:
    if MARK in h:
        h = re.sub(re.escape(MARK) + r"<script>.*?</script>", "", h, flags=re.S)
    i = h.lower().rfind("</head>")
    return h[:i] + SNIPPET + h[i:] if i >= 0 else SNIPPET + h
if __name__ == "__main__":
    for f in sys.argv[1:]:
        p = pathlib.Path(f); p.write_text(inject(p.read_text(encoding="utf-8")), encoding="utf-8"); print("posthog ->", f)
