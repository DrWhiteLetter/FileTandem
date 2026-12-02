/** Generation checks prevent slow obsolete replies from changing the visible folder. */
export class DirectoryBrowser {
  #generation=0;
  #pending;
  constructor({list,parent,start,onChange=() => {}}) {this.list=list;this.parentPath=parent;this.state={path:start,entries:[],status:'idle',error:''};this.history=[start];this.index=0;this.onChange=onChange;}
  navigate(path,{history=true,background=false}={}) {
    const pending=this.#navigate(path,history,background);
    this.#pending=pending;
    return pending.finally(()=>{if (this.#pending===pending) this.#pending=undefined;});
  }
  async #navigate(path,history,background) {
    const generation=++this.#generation;
    if (!background || this.state.status!=='ready' || this.state.path!==path) {
      this.state={...this.state,status:'loading',error:''};
      this.onChange(this.state);
    }
    try {
      const result=await this.list(path);
      if (generation !== this.#generation) return;
      if (history && this.state.path !== result.path) {this.history=this.history.slice(0,this.index+1);this.history.push(result.path);this.index=this.history.length-1;}
      this.state={path:result.path,entries:result.entries,status:'ready',error:''}; this.onChange(this.state);
    } catch(error) {if (generation !== this.#generation) return;
      const message=['EACCES','EPERM',3].includes(error.code) ? 'Keine Berechtigung für diesen Ordner.':['ENOENT',2].includes(error.code) ? 'Ordner nicht gefunden.':error.code === 'NOT_CONNECTED' ? 'Nicht verbunden.':error.code === 'ENOTDIR' ? 'Pfad ist kein Ordner.':error.code === 'UNSUPPORTED_PROTOCOL' ? 'SCP-Dateiverwaltung folgt in M4; SFTP ist bereits verfügbar.':'Ordner konnte nicht gelesen werden.';
      this.state={...this.state,status:'error',error:message}; this.onChange(this.state);
    }
  }
  refresh({background=false}={}) {return this.navigate(this.state.path,{history:false,background});}
  async refreshIfCurrent(path,allowed,options) {
    while (this.#pending && allowed()) await this.#pending;
    if (allowed() && this.state.path===path) await this.refresh(options);
  }
  up() {return this.navigate(this.parentPath(this.state.path));}
  async back() {if (this.index > 0) {const previous=this.index;this.index--; await this.navigate(this.history[this.index],{history:false});if (this.state.status === 'error') this.index=previous;}}
  async forward() {if (this.index+1 < this.history.length) {const previous=this.index;this.index++;await this.navigate(this.history[this.index],{history:false});if (this.state.status === 'error') this.index=previous;}}
  invalidate() {this.#generation++;this.state={...this.state,entries:[],status:'disconnected',error:''};this.onChange(this.state);}
}
