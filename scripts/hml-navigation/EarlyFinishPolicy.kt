package br.com.apois.navigation.lab

// UI intent only. Existing host/backend is the sole completion authority.
// Arrival is a navigation hint, not an eligibility requirement.
internal enum class FinishPrompt { BLOCKED, CONFIRM_EARLY, READY }
internal fun finishPrompt(phase:RidePhase,busy:Boolean,arrived:Boolean):FinishPrompt =
    if(phase!=RidePhase.TRIP||busy)FinishPrompt.BLOCKED
    else if(arrived)FinishPrompt.READY else FinishPrompt.CONFIRM_EARLY
internal fun finishAction(hostOperationsOnly:Boolean):RideAction =
    if(hostOperationsOnly)RideAction.RETURN else RideAction.FINISH
