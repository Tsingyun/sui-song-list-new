"""Run Open Image Denoise's HDR filter on Cycles' linear buffers."""
from ctypes import CDLL, POINTER, byref, c_void_p, c_int, c_char_p, c_size_t
from pathlib import Path
import os
import bpy
import numpy as np

def clean(image):
    path = os.getenv("OIDN_LIBRARY") or str(Path(bpy.app.binary_path).parent/'blender.shared/OpenImageDenoise.dll')
    lib = CDLL(path)
    def api(name, result, *params):
        fn = getattr(lib, 'oidn'+name)
        fn.restype, fn.argtypes = result, params
        return fn

    ptr = c_void_p
    # CPU device allows direct use of Blender's host RGBA memory.
    device = api('NewDevice',ptr,c_int)(1)
    if not device:
        raise RuntimeError('OIDN CPU device unavailable')
    def check():
        message = c_char_p()
        if api('GetDeviceError',c_int,ptr,POINTER(c_char_p))(device,byref(message)):
            raise RuntimeError(message.value)
    filt = None
    try:
        api('CommitDevice',None,ptr)(device)
        check()
        filt = api('NewFilter',ptr,ptr,c_char_p)(device,b'RT')
        check()
        api('SetFilterBool',None,ptr,c_char_p,c_int)(filt,b'hdr',1)
        w,h = image.size
        data = np.empty(w*h*4,np.float32)
        image.pixels.foreach_get(data)
        bind = api('SetSharedFilterImage',None,ptr,c_char_p,ptr,c_int,*([c_size_t]*5))
        for name in (b'color',b'output'):
            bind(filt,name,data.ctypes.data,3,w,h,0,16,16*w)
        api('CommitFilter',None,ptr)(filt)
        check()
        api('ExecuteFilter',None,ptr)(filt)
        check()
        image.pixels.foreach_set(data)
        image.update()
    finally:
        if filt: api('ReleaseFilter',None,ptr)(filt)
        api('ReleaseDevice',None,ptr)(device)
