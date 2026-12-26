# How the arms hang (left one's side; the right one is made as a left one and turned over).
import numpy as np
HAND=1.035   # a hand of 19 cm on 175 cm
HANG={'left':np.array([(18.547,-22.096,-2.373),(22.815,-47.203,-3.88),(24.597,-72.658,2.739)]),'right':np.array([(18.547,-22.096,-2.373),(22.821,-47.236,-3.127),(24.574,-72.288,4.889)])}
ROLL=0
PALM={'left':(.60,0,.80),'right':(.64,0,.77)}          # where the hand's back looks
HANDWAY={'left':(.075,-.98,.165),'right':(.045,-.98,.15)}  # from the wrist to the middle knuckle
CURL={'left':{'index':(17,24,10),'middle':(21,30,13),'ring':(25,33,15),'little':(28,30,14)},'right':{'index':(20,27,12),'middle':(24,33,15),'ring':(28,36,17),'little':(31,33,16)}}
SPREAD={'left':{'index':12,'middle':4,'ring':-5,'little':-20},'right':{'index':11,'middle':3,'ring':-5,'little':-21}}
THUMB={'left':[(24,8,14),(4,-4,0),(2,-16,0)],'right':[(27,5,16),(3,-6,0),(2,-20,0)]}
