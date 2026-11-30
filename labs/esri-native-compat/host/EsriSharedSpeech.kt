package br.com.apois.esri.lab

import android.os.Looper
import br.com.apois.navigation.lab.SharedGuidanceAudio
import br.com.apois.navigation.lab.NavigationVoicePermit

// Same engine and exclusive permit as the already reviewed restored host.
// The host must prove Web Speech stopped before acquiring. No other TTS.
internal class EsriSharedSpeech private constructor(private val lease:Lease,
    private val permit:NavigationVoicePermit?):HostSpeech {
    private var closed=false
    private fun main(){check(Looper.myLooper()==Looper.getMainLooper())}
    override fun ready():Boolean { main();return !closed&&permit?.isCurrent()==true }
    override fun offer(lease:Lease,text:String,stillCurrent:()->Boolean){
        main()
        if(this.lease!=lease||!ready()||!runCatching{stillCurrent()}.getOrDefault(false))return
        if(permit?.speak(text)!=true)close()
    }
    override fun stop(lease:Lease){
        main();if(this.lease==lease&&ready()&&permit?.stop()!=true)close()
    }
    fun close(){main();if(!closed){closed=true;permit?.release()}}
    companion object {
        fun acquire(lease:Lease,webStopped:Boolean,voiceEnabled:Boolean,stillCurrent:()->Boolean):EsriSharedSpeech? {
            check(Looper.myLooper()==Looper.getMainLooper())
            if(!webStopped||!runCatching{stillCurrent()}.getOrDefault(false))return null
            if(!voiceEnabled)return EsriSharedSpeech(lease,null)
            return SharedGuidanceAudio.acquire(true,stillCurrent)?.let{EsriSharedSpeech(lease,it)}
        }
    }
}
