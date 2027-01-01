"""Count how often a lightmap texel centre sits inside two distinct triangles."""
import numpy as np


def check_layout(uv, resolution):
    points=np.asarray(uv,dtype=np.float64)*resolution-.5
    lo=np.ceil(points.min(axis=1)).astype(int)
    hi=np.floor(points.max(axis=1)).astype(int)
    if lo.min()<0 or hi.max()>=resolution:
        raise ValueError("Light UVs outside atlas")
    dims=np.maximum(hi-lo+1,0)
    counts=dims[:,0]*dims[:,1]
    end=np.cumsum(counts)
    starts=end-counts
    seen=np.zeros(resolution*resolution,dtype=np.uint8)
    for base in range(0,int(end[-1]),240000):
        flat=np.arange(base,min(base+240000,end[-1]))
        face=np.searchsorted(end,flat,side='right')
        ix=flat-starts[face]
        y,x=np.divmod(ix,dims[face,0])
        x+=lo[face,0]
        y+=lo[face,1]
        inside=np.zeros(len(flat),dtype=np.int8)
        for k in range(3):
            a=points[face,k]
            d=points[face,(k+1)%3]-a
            edge=d[:,0]*(y-a[:,1])-d[:,1]*(x-a[:,0])
            # Disregard shared edges and sub-pixel numerical noise.
            pad=.001*(np.abs(d[:,0])+np.abs(d[:,1]))
            inside+=(edge>pad).astype(np.int8)-(edge < -pad).astype(np.int8)
        idx=(y*resolution+x)[np.abs(inside)==3]
        np.add.at(seen,idx,1)
    return int(np.count_nonzero(seen>1))
