class apiError extends Error{
    constructor(
        statusCode,
        message="Something went wrong",
        errors = [],
        stack =""

    ){
        super(message)
        this.statusCode = statusCode
        this.data = null
        this.message =message
        this.success = false
        this.errors = errors
        if(!stack){
            Error.captureStackTrace(this, this.constructor)
        }else{
             this.stack= stack
        }
    }
}

export {apiError}